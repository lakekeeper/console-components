/**
 * Reads a LakeBI object (semantic model, report, geo layer) stored as a generic
 * table: immutable `vN` files plus a `current.json` pointer under the table's base
 * location (LakeBI ADR-0013). Reads use the generic table's vended credentials.
 */
import { useFunctions } from '@/plugins/functions';
import { isForbiddenError, isNotFoundError } from '@/common/errorUtils';
import {
  StorageListError,
  useStorageExplorer,
  type StorageLoadResult,
} from '@/composables/useStorageExplorer';
import { hasVendedCredentials } from '@/composables/useVendedCredentials';

export interface LakeBIPointer {
  version: number;
  file: string;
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

const decoder = new TextDecoder();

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

  return { readCurrent, loadStorage };
}
