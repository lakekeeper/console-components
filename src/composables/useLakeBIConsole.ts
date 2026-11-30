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
import { compiledSql } from '@/composables/loqe/sql';
import { stsDisabled } from '@/common/vendedCredentials';
import { isForbiddenError, isNotFoundError } from '@/common/errorUtils';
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

export function useLakeBIConsole(opts: { warehouseId: string; warehouseName: string }) {
  const functions = useFunctions();
  const appConfig = inject<{ baseUrlPrefix?: string; enabledAuthentication?: boolean }>(
    'appConfig',
    {},
  );
  const loqe = useLoQE({ baseUrlPrefix: appConfig.baseUrlPrefix ?? '' });
  const userStore = useUserStore();
  const visual = useVisualStore();
  const { readCurrent } = useLakeBIObject();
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
    async run(sqlText: string): Promise<{ columns: string[]; rows: unknown[][] }> {
      if (!attached) attached = attach().catch((e) => ((attached = null), Promise.reject(e)));
      await attached;
      // The compiler's output, not catalog text spliced into SQL: identifiers and
      // literals are quoted by @lakebi/core.
      const r = await loqe.engine.query(compiledSql(sqlText), {});
      return { columns: r.columns, rows: r.rows };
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

  return { backend, resolver, relationFor };
}
