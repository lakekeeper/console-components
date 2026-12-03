/**
 * Runs LakeBI reports inside the console: an execution backend on LoQE and a
 * source resolver over the catalog. Both satisfy `@lakebi/ui`'s `ExecutionBackend`
 * and `SourceResolver` structurally, so this library does not depend on
 * `@lakebi/ui` (LakeBI ADR-0014). Call in a component's setup.
 */
import { inject } from 'vue';
import { useFunctions } from '@/plugins/functions';
import { useLoQE } from '@/composables/useLoQE';
import { useUserStore } from '@/stores/user';
import { useVisualStore } from '@/stores/visual';
import { useLoQEStore } from '@/stores/loqe';
import type { LoQERunOrigin } from '@/composables/loqe/types';
import { compiledSql } from '@/composables/loqe/sql';
import { stsDisabled } from '@/common/vendedCredentials';
import { getErrorCode, isForbiddenError, isNotFoundError } from '@/common/errorUtils';
import { LakeBIReadError, useLakeBIObject } from '@/composables/useLakeBIObject';

/** Thrown for sources the reader may not read; `@lakebi/ui` matches it by name. */
export class LakeBIAccessDenied extends Error {
  constructor(message = 'You do not have access to this source') {
    super(message);
    this.name = 'AccessDenied';
  }
}

export interface LakeBITabularRef {
  namespace: string[];
  name: string;
}

const NS_SEP = '\x1F';
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** What a LakeBI query is for; recorded with the run in LoQE's history. */
export interface LakeBIQueryMeta {
  /** The visual, measure, preview… that ran it. */
  label?: string;
  /** Plumbing (schema lookups): not recorded. */
  internal?: boolean;
}

export function useLakeBIConsole(opts: {
  warehouseId: string;
  warehouseName: string;
  /** Record runs in LoQE's history under this report, model or view. Set it once known. */
  origin?: Omit<LoQERunOrigin, 'label'>;
}) {
  const functions = useFunctions();
  const appConfig = inject<{ baseUrlPrefix?: string; enabledAuthentication?: boolean }>(
    'appConfig',
    {},
  );
  const loqe = useLoQE({ baseUrlPrefix: appConfig.baseUrlPrefix ?? '' });
  const userStore = useUserStore();
  const visual = useVisualStore();
  const { readCurrent, save, listVersions, readVersion } = useLakeBIObject();
  const loqeStore = useLoQEStore();

  /** One history entry per run; each report/model keeps its own capped list (its `tabId`). */
  function record(
    sqlText: string,
    started: number,
    meta: LakeBIQueryMeta | undefined,
    rows: number,
    error?: string,
  ) {
    const origin = opts.origin;
    if (!origin || meta?.internal) return;
    try {
      loqeStore.addHistoryEntry({
        id: crypto.randomUUID(),
        sql: sqlText,
        executedAt: started,
        durationMs: Math.round(performance.now() - startedPerf.get(started)!),
        rowCount: rows,
        ...(error ? { error } : {}),
        tabId: `lakebi:${origin.kind}:${opts.warehouseId}:${origin.url ?? origin.name}`,
        name: meta?.label ? `${origin.name} · ${meta.label}` : origin.name,
        origin: { ...origin, ...(meta?.label ? { label: meta.label } : {}) },
      });
    } catch {
      // history is a convenience; a failed write must not fail the report
    } finally {
      startedPerf.delete(started);
    }
  }
  const startedPerf = new Map<number, number>();
  let attached: Promise<void> | null = null;

  async function attach(): Promise<void> {
    const warehouse = await functions.getWarehouse(opts.warehouseId, false);
    if (stsDisabled(warehouse?.['storage-profile'] as Record<string, any>))
      throw new Error(
        `Warehouse “${opts.warehouseName}” does not vend storage credentials, so reports cannot read its tables in the browser.`,
      );
    await loqe.attachCatalog({
      catalogName: opts.warehouseName,
      restUri: functions.icebergCatalogUrlSuffixed(),
      accessToken: appConfig.enabledAuthentication ? userStore.user?.access_token || '' : '',
      projectId: visual.projectSelected['project-id'] || undefined,
    });
  }

  /** LoQE backend. Queries skip LoQE's history: they are the report's, not the user's. */
  const backend = {
    async run(
      sqlText: string,
      _signal?: AbortSignal,
      meta?: LakeBIQueryMeta,
    ): Promise<{ columns: string[]; rows: unknown[][] }> {
      if (!attached) attached = attach().catch((e) => ((attached = null), Promise.reject(e)));
      await attached;
      let started = Date.now();
      while (startedPerf.has(started)) started++;
      startedPerf.set(started, performance.now());
      try {
        // The compiler's output, not catalog text spliced into SQL: identifiers and
        // literals are quoted by @lakebi/core.
        const r = await loqe.engine.query(compiledSql(sqlText), {});
        record(sqlText, started, meta, r.rows.length);
        return { columns: r.columns, rows: r.rows };
      } catch (e) {
        record(sqlText, started, meta, 0, String((e as Error)?.message ?? e));
        throw e;
      }
    },
  };

  /** Find a tabular in this warehouse by UUID. */
  async function locate(uuid: string): Promise<LakeBITabularRef> {
    let res;
    try {
      res = await functions.searchTabular(opts.warehouseId, { search: uuid }, false);
    } catch (e) {
      if (isForbiddenError(e)) throw new LakeBIAccessDenied();
      throw e;
    }
    const hit = (res?.tabulars ?? []).find((t) => {
      const id = t['tabular-id'] as unknown as { id?: string } | string;
      return (typeof id === 'string' ? id : id?.id) === uuid;
    });
    if (!hit) throw new LakeBIAccessDenied('This source does not exist or is not visible to you');
    return { namespace: hit['namespace-name'], name: hit['tabular-name'] };
  }

  /** Ossie `source` (`warehouse.ns….table` or `ns….table`) → LoQE relation. */
  function relationFor(source: string): string {
    const parts = source.split('.');
    if (parts[0] === opts.warehouseName) parts.shift();
    const table = parts.pop() ?? '';
    return [opts.warehouseName, parts.join('.'), table].map(q).join('.');
  }

  const resolver = {
    async loadModel(uuid: string) {
      const ref = await locate(uuid);
      let text: string;
      try {
        text = (await readCurrent(opts.warehouseId, ref.namespace.join(NS_SEP), ref.name)).text;
      } catch (e) {
        if (
          e instanceof LakeBIReadError &&
          e.refusal.kind !== 'failed' &&
          e.refusal.kind !== 'empty'
        )
          throw new LakeBIAccessDenied(e.message);
        throw e;
      }
      const core = await import('@lakebi/core');
      const v = await core.validateOssie(text);
      if (!v.model)
        throw new Error(
          `The model “${ref.name}” is not valid Ossie: ${v.diagnostics[0]?.message ?? ''}`,
        );
      const relations: Record<string, string> = {};
      for (const d of v.model.datasets) relations[d.source] = relationFor(d.source);
      return { model: v.model, relations, name: ref.name };
    },

    async loadView(uuid: string) {
      const ref = await locate(uuid);
      let view: any;
      try {
        view = await functions.loadView(
          opts.warehouseId,
          ref.namespace.join(NS_SEP),
          ref.name,
          false,
        );
      } catch (e) {
        if (isForbiddenError(e) || isNotFoundError(e)) throw new LakeBIAccessDenied();
        throw e;
      }
      const meta = view?.metadata;
      const current = meta?.versions?.find(
        (v: any) => v['version-id'] === meta['current-version-id'],
      );
      const rep = current?.representations?.find(
        (r: any) => String(r.dialect).toLowerCase() === 'duckdb',
      );
      if (!rep) throw new Error(`View “${ref.name}” has no duckdb SQL representation`);
      return {
        name: ref.name,
        sql: rep.sql as string,
        context: {
          defaultCatalog: current['default-catalog'] ?? undefined,
          defaultNamespace: current['default-namespace'] ?? ref.namespace,
          alias: opts.warehouseName,
        },
      };
    },

    async isView(path: string[]): Promise<boolean> {
      const name = path[path.length - 1];
      const ns = path.slice(0, -1).join(NS_SEP);
      try {
        await functions.loadView(opts.warehouseId, ns, name, false);
        return true;
      } catch {
        return false;
      }
    },
  };

  const denied = (e: unknown) => {
    if (isForbiddenError(e)) return new LakeBIAccessDenied();
    return e;
  };

  /** Catalog browser for the model and SQL builders (structurally `@lakebi/ui`'s `CatalogBrowser`). */
  const catalog = {
    /** Read late: hosts fill `warehouseName` after setup. */
    get name() {
      return opts.warehouseName;
    },

    /** All visible namespaces, breadth first (capped like the reports portal). */
    async listNamespaces(): Promise<string[][]> {
      const out: string[][] = [];
      const queue: Array<string | undefined> = [undefined];
      while (queue.length && out.length < 500) {
        const parent = queue.shift();
        let token: string | undefined;
        do {
          let page;
          try {
            page = await functions.listNamespaces(opts.warehouseId, parent, token, false);
          } catch (e) {
            if (parent === undefined) throw denied(e);
            break; // a sub-tree we may not list
          }
          for (const ns of page.namespaces as string[][]) {
            out.push(ns);
            queue.push(ns.join(NS_SEP));
          }
          token = page['next-page-token'] as string | undefined;
        } while (token);
      }
      return out;
    },

    async listTables(namespace: string[]): Promise<LakeBITabularRef[]> {
      const out: LakeBITabularRef[] = [];
      let token: string | undefined;
      do {
        let page;
        try {
          page = await functions.listTables(opts.warehouseId, namespace.join(NS_SEP), token, false);
        } catch (e) {
          throw denied(e);
        }
        for (const id of page.identifiers ?? []) out.push({ namespace, name: id.name });
        token = (page['next-page-token'] as string | undefined) ?? undefined;
      } while (token);
      return out;
    },

    async describe(t: LakeBITabularRef) {
      let r;
      try {
        r = await functions.loadTable(opts.warehouseId, t.namespace.join(NS_SEP), t.name, false);
      } catch (e) {
        if (isNotFoundError(e)) throw new LakeBIAccessDenied();
        throw denied(e);
      }
      const meta: any = r?.metadata;
      const schema =
        meta?.schemas?.find((x: any) => x['schema-id'] === meta['current-schema-id']) ??
        meta?.schemas?.[meta.schemas.length - 1];
      const fields: any[] = schema?.fields ?? [];
      const ids = new Set<number>(schema?.['identifier-field-ids'] ?? []);
      return {
        columns: fields.map((f) => ({
          name: String(f.name),
          type: typeof f.type === 'string' ? f.type : String(f.type?.type ?? 'struct'),
          doc: f.doc,
        })),
        identifier: fields.filter((f) => ids.has(f.id)).map((f) => String(f.name)),
      };
    },

    sourceOf: (t: LakeBITabularRef) => [opts.warehouseName, ...t.namespace, t.name].join('.'),
    relationOf: (source: string) => relationFor(source),
  };

  /** Save a LakeBI object version; a `SaveConflict` (by name) when someone saved first. */
  function saveObject(namespace: string[], name: string, format: string) {
    return (text: string, baseVersion: number | null) =>
      save(opts.warehouseId, namespace.join(NS_SEP), name, format, text, baseVersion);
  }

  /** Load the latest version of a LakeBI object. */
  function loadObject(namespace: string[], name: string) {
    return async () => {
      const c = await readCurrent(opts.warehouseId, namespace.join(NS_SEP), name);
      return { text: c.text, version: c.pointer.version };
    };
  }

  /** Version history of a LakeBI object (structurally `@lakebi/ui`'s `HistoryFn` / `ReadVersionFn`). */
  function historyOf(namespace: string[], name: string) {
    return () => listVersions(opts.warehouseId, namespace.join(NS_SEP), name);
  }
  function readVersionOf(namespace: string[], name: string) {
    return (file: string) => readVersion(opts.warehouseId, namespace.join(NS_SEP), name, file);
  }

  /** Create an Iceberg view with a `duckdb` representation (LakeBI ADR-0012). */
  async function createView(spec: {
    namespace: string[];
    name: string;
    sql: string;
    columns: Array<{ name: string; type: string; doc?: string }>;
    description?: string;
  }): Promise<void> {
    try {
      await functions.createView(
        opts.warehouseId,
        spec.namespace.join(NS_SEP),
        {
          name: spec.name,
          schema: {
            type: 'struct',
            'schema-id': 0,
            fields: spec.columns.map((c, i) => ({
              id: i + 1,
              name: c.name,
              type: c.type,
              required: false,
              ...(c.doc ? { doc: c.doc } : {}),
            })),
          } as any,
          'view-version': {
            'version-id': 1,
            'timestamp-ms': Date.now(),
            'schema-id': 0,
            summary: { 'engine-name': 'lakebi' },
            representations: [{ type: 'sql', sql: spec.sql, dialect: 'duckdb' }],
            'default-namespace': spec.namespace,
          },
          properties: spec.description ? { comment: spec.description } : {},
        },
        false,
      );
    } catch (e) {
      if (isForbiddenError(e)) throw new LakeBIAccessDenied();
      if (getErrorCode(e) === 409)
        throw new Error(
          `Something named “${spec.name}” already exists in ${spec.namespace.join('.')}.`,
        );
      throw new Error(String((e as any)?.error?.message ?? (e as Error)?.message ?? e));
    }
  }

  /** Completions for LoQE's SqlEditor, over the attached warehouse. */
  async function fetchCompletions(qualifier: string) {
    if (!attached) attached = attach().catch((e) => ((attached = null), Promise.reject(e)));
    try {
      await attached;
    } catch {
      return [];
    }
    return loqe.fetchCompletionItems(qualifier);
  }

  /** Semantic models and views in this warehouse a report can use (structurally `ListSourcesFn`). */
  async function listSources() {
    const out: Array<{ kind: 'model' | 'view'; uuid: string; name: string; namespace: string[] }> =
      [];
    const namespaces = await catalog.listNamespaces();
    await Promise.all(
      namespaces.map(async (ns) => {
        const id = ns.join(NS_SEP);
        try {
          let token: string | undefined;
          do {
            const g = await functions.listGenericTables(opts.warehouseId, id, token, false);
            for (const t of g.identifiers ?? [])
              if (t.format === 'ossie' && t.id)
                out.push({ kind: 'model', uuid: t.id, name: t.name, namespace: ns });
            token = (g['next-page-token'] as string | undefined) ?? undefined;
          } while (token);
        } catch {
          // namespace whose generic tables are not visible: skipped
        }
        try {
          let token: string | undefined;
          do {
            const v = await functions.listViewsWithUuids(opts.warehouseId, id, token, false);
            (v.identifiers ?? []).forEach((t, i) => {
              const uuid = v['table-uuids']?.[i];
              if (uuid) out.push({ kind: 'view', uuid, name: t.name, namespace: ns });
            });
            token = (v['next-page-token'] as string | undefined) ?? undefined;
          } while (token);
        } catch {
          // views not visible: skipped
        }
      }),
    );
    return out.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  }

  return {
    listSources,
    backend,
    resolver,
    relationFor,
    catalog,
    saveObject,
    loadObject,
    historyOf,
    readVersionOf,
    createView,
    fetchCompletions,
  };
}
