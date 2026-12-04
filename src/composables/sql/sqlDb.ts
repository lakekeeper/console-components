import type { SqlHistoryEntry } from './types';
import type { SqlPlanNode } from './runProfile';
import { LEGACY_SQL_DB_NAME } from '../../stores/legacyStorage';

/**
 * SQL's run history in IndexedDB: each run under its id in `runs`, and its
 * plan under the same id in `plans`.
 *
 * Not in the persisted Pinia store with the rest of SQL's state. That one is
 * written to localStorage whole, on every change: a thousand runs would be
 * megabytes rewritten per run, close to localStorage's ~5 MB shared with the
 * whole console — and a full localStorage stops every persisted store from
 * saving. Here each run is its own record, written alone.
 *
 * The store still holds the runs in memory (Pinia, reactive) for the History
 * view; this is where they survive a reload. Best effort throughout: a private
 * window or blocked site data has no IndexedDB, and SQL then keeps history for
 * the session only.
 */

const DB_NAME = 'lakekeeper-sql';
const DB_VERSION = 2;
const RUNS = 'runs';
const PLANS = 'plans';
type StoreName = typeof RUNS | typeof PLANS;

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  opening ??= openCurrent().then(async (db) => {
    if (db) await moveLegacyDb(db);
    return db;
  });
  return opening;
}

/**
 * The database older builds kept under the SQL page's old name (LoQE), or null
 * when there is none: opened without a version, a missing database fires
 * `upgradeneeded`, and aborting that leaves nothing created.
 */
function openLegacy(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(LEGACY_SQL_DB_NAME);
      req.onupgradeneeded = () => req.transaction?.abort();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Copy the old database's runs and plans into this one, in one transaction,
 * and delete the old database only once that has committed. Interrupted, it
 * runs again on the next load; `put` makes a second copy harmless.
 */
async function moveLegacyDb(db: IDBDatabase): Promise<void> {
  const legacy = await openLegacy();
  if (!legacy) return;
  try {
    const stores = [RUNS, PLANS].filter((s) => legacy.objectStoreNames.contains(s));
    const read = await new Promise<{ runs: unknown[]; plans: [IDBValidKey, unknown][] } | null>(
      (resolve) => {
        if (!stores.length) return resolve({ runs: [], plans: [] });
        try {
          const tx = legacy.transaction(stores, 'readonly');
          const out = { runs: [] as unknown[], plans: [] as [IDBValidKey, unknown][] };
          if (stores.includes(RUNS)) {
            const r = tx.objectStore(RUNS).getAll();
            r.onsuccess = () => (out.runs = r.result);
          }
          if (stores.includes(PLANS)) {
            const keys = tx.objectStore(PLANS).getAllKeys();
            const values = tx.objectStore(PLANS).getAll();
            values.onsuccess = () => (out.plans = keys.result.map((k, i) => [k, values.result[i]]));
          }
          tx.oncomplete = () => resolve(out);
          tx.onerror = () => resolve(null);
          tx.onabort = () => resolve(null);
        } catch {
          resolve(null);
        }
      },
    );
    if (!read) return;
    const written = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([RUNS, PLANS], 'readwrite');
        for (const run of read.runs) tx.objectStore(RUNS).put(run);
        for (const [key, plan] of read.plans) tx.objectStore(PLANS).put(plan, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    legacy.close();
    // Not awaited: a tab still on an older build keeps it open, and the delete
    // waits for that tab; until then its new runs are copied on the next load.
    if (written) indexedDB.deleteDatabase(LEGACY_SQL_DB_NAME);
  } catch {
    legacy.close();
  }
}

function openCurrent(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        // Version 1 had plans only.
        if (!db.objectStoreNames.contains(PLANS)) db.createObjectStore(PLANS);
        if (!db.objectStoreNames.contains(RUNS)) db.createObjectStore(RUNS, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function run<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | null> {
  return open().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null);
        try {
          const tx = db.transaction(store, mode);
          const req = work(tx.objectStore(store));
          if (req) {
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
          } else {
            tx.oncomplete = () => resolve(true as T);
            tx.onerror = () => resolve(null);
          }
          // An aborted transaction (quota, a closing database) fires neither
          // success nor complete; settle anyway, as a failure.
          tx.onabort = () => resolve(null);
        } catch {
          resolve(null);
        }
      }),
  );
}

/** Plain data only: a reactive proxy cannot be cloned into IndexedDB. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

// ── Runs ────────────────────────────────────────────────────────────

/** Every kept run, in no particular order (the store sorts them). */
export function loadRuns(): Promise<SqlHistoryEntry[] | null> {
  return run<SqlHistoryEntry[]>(RUNS, 'readonly', (s) => s.getAll());
}

export function saveRun(entry: SqlHistoryEntry): Promise<unknown> {
  return run(RUNS, 'readwrite', (s) => s.put(plain(entry)));
}

/**
 * Write many runs in one transaction (moving the old localStorage history
 * over). True once the transaction has committed, false otherwise.
 */
export async function saveRuns(entries: SqlHistoryEntry[]): Promise<boolean> {
  const done = await run<boolean>(RUNS, 'readwrite', (s) => {
    for (const e of entries) s.put(plain(e));
  });
  return done === true;
}

export function deleteRuns(ids: string[]): Promise<unknown> {
  if (!ids.length) return Promise.resolve(null);
  return Promise.all([
    run(RUNS, 'readwrite', (s) => {
      for (const id of ids) s.delete(id);
    }),
    run(PLANS, 'readwrite', (s) => {
      for (const id of ids) s.delete(id);
    }),
  ]);
}

export function clearRuns(): Promise<unknown> {
  return Promise.all([run(RUNS, 'readwrite', (s) => s.clear()), clearPlans()]);
}

// ── Plans ───────────────────────────────────────────────────────────

export function savePlan(id: string, plan: SqlPlanNode): Promise<unknown> {
  return run(PLANS, 'readwrite', (s) => s.put(plain(plan), id));
}

export function loadPlan(id: string): Promise<SqlPlanNode | null> {
  return run<SqlPlanNode | undefined>(PLANS, 'readonly', (s) => s.get(id)).then((p) => p ?? null);
}

export function clearPlans(): Promise<unknown> {
  return run(PLANS, 'readwrite', (s) => s.clear());
}

/**
 * Drop plans whose run is no longer stored. The runs and the plans are read in
 * the same transaction that deletes, so a run saved meanwhile keeps its plan.
 */
export async function prunePlans(): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([RUNS, PLANS], 'readwrite');
      const runKeys = tx.objectStore(RUNS).getAllKeys();
      const planKeys = tx.objectStore(PLANS).getAllKeys();
      // Requests in a transaction complete in order: the runs are read by now.
      planKeys.onsuccess = () => {
        const runs = new Set((runKeys.result ?? []).map(String));
        for (const k of planKeys.result) if (!runs.has(String(k))) tx.objectStore(PLANS).delete(k);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
