/**
 * Reads a LakeBI object (semantic model, report, geo layer) stored as a generic
 * table: immutable `vN` files plus a `current.json` pointer under the table's base
 * location (LakeBI ADR-0013). Reads use the generic table's vended credentials.
 */
import { useFunctions } from '@/plugins/functions';
import { getErrorCode, isForbiddenError, isNotFoundError } from '@/common/errorUtils';
import {
  ObjectExists,
  StorageListError,
  useStorageExplorer,
  type StorageLoadResult,
} from '@/composables/useStorageExplorer';
import { hasVendedCredentials } from '@/composables/useVendedCredentials';

export interface LakeBIPointer {
  version: number;
  file: string;
}

export interface LakeBIVersion {
  version: number;
  file: string;
  size?: number;
  /** When storage last wrote the file (ISO). */
  savedAt?: string;
}

export interface LakeBIContent {
  format: string;
  pointer: LakeBIPointer;
  text: string;
  location: string;
}

/** Why the content could not be read; each needs its own message (DESIGN.md "Reporting"). */
export type LakeBIReadRefusal =
  | { kind: 'not-visible'; message: string }
  | { kind: 'no-credentials'; message: string }
  | { kind: 'empty'; message: string }
  | { kind: 'failed'; message: string };

export class LakeBIReadError extends Error {
  constructor(public refusal: LakeBIReadRefusal) {
    super(refusal.message);
    this.name = 'LakeBIReadError';
  }
}

/** Someone saved a newer version first; `@lakebi/ui` matches it by name. */
export class LakeBISaveConflict extends Error {
  constructor(public currentVersion: number) {
    super(`Someone else saved version ${currentVersion} while you were editing.`);
    this.name = 'SaveConflict';
  }
}

/** File extension of version files per format. */
export const LAKEBI_EXT: Record<string, { ext: string; type: string }> = {
  ossie: { ext: 'ossie.yaml', type: 'application/yaml' },
  'lakebi-report': { ext: 'json', type: 'application/json' },
  'lakebi-geo': { ext: 'geojson', type: 'application/geo+json' },
};

const decoder = new TextDecoder();
const errorText = (e: unknown) => String((e as any)?.error?.message ?? (e as Error)?.message ?? e);

export function useLakeBIObject() {
  const functions = useFunctions();
  const explorer = useStorageExplorer();

  async function loadStorage(
    warehouseId: string,
    namespaceId: string,
    name: string,
  ): Promise<{ res: StorageLoadResult; format: string }> {
    let g: any;
    try {
      g = await functions.loadGenericTable(warehouseId, namespaceId, name, false);
    } catch (e) {
      if (isForbiddenError(e) || isNotFoundError(e))
        throw new LakeBIReadError({
          kind: 'not-visible',
          message: `“${name}” does not exist or is not visible to you.`,
        });
      throw new LakeBIReadError({ kind: 'failed', message: String((e as Error)?.message ?? e) });
    }
    const res: StorageLoadResult = {
      location: g?.table?.['base-location'] || '',
      config: g?.config,
      'storage-credentials': g?.['storage-credentials'],
    };
    if (!hasVendedCredentials(res)) {
      try {
        const creds: any = await functions.loadGenericTableCredentials(
          warehouseId,
          namespaceId,
          name,
          false,
        );
        if (creds?.['storage-credentials']?.length)
          res['storage-credentials'] = creds['storage-credentials'];
      } catch {
        // reported below as missing credentials
      }
    }
    if (!hasVendedCredentials(res))
      throw new LakeBIReadError({
        kind: 'no-credentials',
        message:
          'The catalog did not hand out storage credentials for this object, so its content cannot be read. Reading it needs the read-data right on it.',
      });
    return { res, format: String(g?.table?.format ?? '') };
  }

  async function readText(res: StorageLoadResult, path: string): Promise<string> {
    return decoder.decode(await explorer.getObject(res, path));
  }

  /** Read the current version of a LakeBI object. */
  async function readCurrent(
    warehouseId: string,
    namespaceId: string,
    name: string,
  ): Promise<LakeBIContent> {
    const { res, format } = await loadStorage(warehouseId, namespaceId, name);
    const root = explorer.rootPrefix(res.location);
    let pointer: LakeBIPointer;
    try {
      pointer = JSON.parse(await readText(res, `${root}current.json`));
    } catch (e) {
      if (e instanceof StorageListError && (e.status === 404 || e.kind === 'forbidden'))
        throw new LakeBIReadError(
          e.status === 404
            ? { kind: 'empty', message: 'Nothing has been saved to this object yet.' }
            : { kind: 'no-credentials', message: 'Storage refused the read: ' + e.message },
        );
      throw new LakeBIReadError({ kind: 'failed', message: String((e as Error)?.message ?? e) });
    }
    if (!pointer?.file || typeof pointer.version !== 'number')
      throw new LakeBIReadError({
        kind: 'failed',
        message: '`current.json` does not name a version file.',
      });
    try {
      const text = await readText(res, `${root}${pointer.file.replace(/^\/+/, '')}`);
      return { format, pointer, text, location: res.location };
    } catch (e) {
      throw new LakeBIReadError({
        kind: 'failed',
        message: `Version ${pointer.version} (${pointer.file}) could not be read: ${(e as Error).message}`,
      });
    }
  }

  async function readPointer(res: StorageLoadResult): Promise<LakeBIPointer | null> {
    try {
      return JSON.parse(await readText(res, `${explorer.rootPrefix(res.location)}current.json`));
    } catch (e) {
      if (e instanceof StorageListError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * Save a new version (ADR-0013): create the generic table on the first save,
   * write `v{n}` create-only, then point `current.json` at it. Throws
   * `LakeBISaveConflict` when `baseVersion` is no longer the latest.
   */
  async function save(
    warehouseId: string,
    namespaceId: string,
    name: string,
    format: string,
    text: string,
    baseVersion: number | null,
  ): Promise<{ version: number }> {
    const kind = LAKEBI_EXT[format];
    if (!kind) throw new Error(`Unknown LakeBI format ${format}`);
    if (baseVersion === null) {
      try {
        await functions.createGenericTable(warehouseId, namespaceId, { name, format }, false);
      } catch (e) {
        // 409: it exists already — fine if it is this format and still empty
        // (checked below), e.g. created by a save that failed half-way.
        if (getErrorCode(e) !== 409) {
          if (isForbiddenError(e))
            throw new Error('You are not allowed to create objects in this namespace.');
          throw new Error(`Could not create “${name}”: ${errorText(e)}`);
        }
      }
    }
    const { res, format: existing } = await loadStorage(warehouseId, namespaceId, name);
    if (existing && existing !== format)
      throw new Error(`Something else named “${name}” (${existing}) already exists here.`);
    const root = explorer.rootPrefix(res.location);
    const current = await readPointer(res).catch((e) => {
      throw new Error(`Could not read the current version: ${errorText(e)}`);
    });
    if ((current?.version ?? null) !== baseVersion)
      throw new LakeBISaveConflict(current?.version ?? 0);
    const version = (baseVersion ?? 0) + 1;
    const file = `v${version}.${kind.ext}`;
    const refused = (e: unknown) =>
      e instanceof StorageListError && e.kind === 'forbidden'
        ? new Error(
            'Storage refused the write. Saving needs the write-data right on this object (the catalog then hands out write credentials).',
          )
        : e;
    try {
      await explorer.putObjectIfAbsent(
        res,
        `${root}${file}`,
        new Blob([text], { type: kind.type }),
      );
    } catch (e) {
      if (e instanceof ObjectExists) throw new LakeBISaveConflict(version);
      throw refused(e);
    }
    const pointer = { version, file, saved_at: new Date().toISOString() };
    try {
      await explorer.putObject(
        res,
        `${root}current.json`,
        new File([JSON.stringify(pointer)], 'current.json', { type: 'application/json' }),
      );
    } catch (e) {
      throw refused(e);
    }
    return { version };
  }

  /** All saved versions (the immutable `vN` files), newest first. */
  async function listVersions(
    warehouseId: string,
    namespaceId: string,
    name: string,
  ): Promise<LakeBIVersion[]> {
    const { res } = await loadStorage(warehouseId, namespaceId, name);
    const root = explorer.rootPrefix(res.location);
    let entries;
    try {
      entries = await explorer.listPrefix(res, root);
    } catch (e) {
      if (e instanceof StorageListError && e.kind === 'forbidden')
        throw new LakeBIReadError({
          kind: 'no-credentials',
          message: 'Storage refused to list the versions: ' + e.message,
        });
      throw new LakeBIReadError({ kind: 'failed', message: errorText(e) });
    }
    return entries
      .filter((e) => !e.isFolder)
      .map((e) => ({ e, m: /^v(\d+)\./.exec(e.name) }))
      .filter((x) => x.m)
      .map(({ e, m }) => ({
        version: Number(m![1]),
        file: e.name,
        size: e.size,
        savedAt: e.lastModified,
      }))
      .sort((a, b) => b.version - a.version);
  }

  /** The text of one saved version file. */
  async function readVersion(
    warehouseId: string,
    namespaceId: string,
    name: string,
    file: string,
  ): Promise<string> {
    const { res } = await loadStorage(warehouseId, namespaceId, name);
    const root = explorer.rootPrefix(res.location);
    try {
      return await readText(res, `${root}${file.replace(/^\/+/, '')}`);
    } catch (e) {
      throw new LakeBIReadError({
        kind: 'failed',
        message: `${file} could not be read: ${errorText(e)}`,
      });
    }
  }

  return { readCurrent, loadStorage, save, listVersions, readVersion };
}
