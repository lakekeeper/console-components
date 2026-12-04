/**
 * The SQL page was called LoQE, and kept its state in this browser under that
 * name. These keys move once to the new name, before the stores read them:
 * copied, then the old key removed. If the new key is already there (another
 * tab got here first), it wins and the old one just goes.
 *
 * TODO(remove with Lakekeeper 0.17): LoQE → SQL migration. Delete this file and its
 * callers (stores/sql.ts, stores/visual.ts, composables/sql/sqlDb.ts) together.
 */
const LOCAL_STORAGE_MOVES: ReadonlyArray<readonly [string, string]> = [
  ['loqe', 'sql'],
  ['loqe-history-migration', 'sql-history-migration'],
  ['lakekeeper.loqe.historyDetailsWidth', 'lakekeeper.sql.historyDetailsWidth'],
];

/** The SQL page's query tabs, inside the `visual` store (`warehouseSqlData`). */
export const LEGACY_SQL_TAB_KEY = '__loqe__';

/** The IndexedDB database that held run history and plans. */
export const LEGACY_SQL_DB_NAME = 'lakekeeper-loqe';

/** Synchronous and idempotent: call before a store that reads these keys hydrates. */
export function migrateLegacyLocalStorage(): void {
  try {
    for (const [from, to] of LOCAL_STORAGE_MOVES) {
      const value = localStorage.getItem(from);
      if (value === null) continue;
      if (localStorage.getItem(to) === null) localStorage.setItem(to, value);
      localStorage.removeItem(from);
    }
  } catch {
    // Storage unavailable: nothing was kept under the old name either.
  }
}

/**
 * Moves the query tabs kept under the old key in a persisted `visual` state.
 * Run from that store's `migrate`, so on every hydrate; a no-op once moved.
 */
export function migrateLegacySqlTabs(state: any, newKey: string): void {
  const data = state?.warehouseSqlData;
  if (!data || typeof data !== 'object' || !(LEGACY_SQL_TAB_KEY in data)) return;
  data[newKey] ??= data[LEGACY_SQL_TAB_KEY];
  delete data[LEGACY_SQL_TAB_KEY];
}
