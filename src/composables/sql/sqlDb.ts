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
const DB_VERSION = 3;
const RUNS = 'runs';
const PLANS = 'plans';
/** Bookkeeping that clearing history must not touch (version 3). */
const META = 'meta';
const LEGACY_MOVED = 'legacyMoved';
type StoreName = typeof RUNS | typeof PLANS;

/** The old build opened its database at version 2; we open it one above. */
const LEGACY_EXCLUSIVE_VERSION = 3;
/** How long a load waits for the old database before going on without it. */
const LEGACY_WAIT_MS = 3000;

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  opening ??= openCurrent().then(async (db) => {
    // TODO(remove with Lakekeeper 0.17): LoQE → SQL migration: drop moveLegacyDb,
    // readLegacy, deleteLegacyDb and LEGACY_*. Keep META and DB_VERSION 3.
    if (db) await moveLegacyDb(db);
    return db;
  });
  return opening;
}

type LegacyRecords = { runs: unknown[]; plans: [IDBValidKey, unknown][] };

/**
 * Read the database older builds kept under the SQL page's old name (LoQE).
 *
 * Opened one version above the old build's, so the browser runs our upgrade
 * only once every other connection — a tab still on the old build — has
 * closed: nothing can write to it while we read. The upgrade is then aborted,
 * leaving the database as it was (or, when there was none, not creating one).
 *
 * Resolves to the records, to `'none'` when there is no old database, or to
 * null when it could not be read now (blocked by an old tab, too slow, an
 * error): the move is retried on the next load. A late upgrade after we gave
 * up is aborted without reading.
 */
function readLegacy(): Promise<LegacyRecords | 'none' | null> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (v: LegacyRecords | 'none' | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(v);
    };
    const timer = setTimeout(() => settle(null), LEGACY_WAIT_MS);
    try {
      const req = indexedDB.open(LEGACY_SQL_DB_NAME, LEGACY_EXCLUSIVE_VERSION);
      req.onblocked = () => settle(null);
      req.onupgradeneeded = (e) => {
        const tx = req.transaction!;
        if (settled) return tx.abort();
        if (e.oldVersion === 0) {
          tx.abort();
          return settle('none');
        }
        const db = req.result;
        const out: LegacyRecords = { runs: [], plans: [] };
        const reads: IDBRequest[] = [];
        if (db.objectStoreNames.contains(RUNS)) {
          const r = tx.objectStore(RUNS).getAll();
          r.onsuccess = () => (out.runs = r.result);
          reads.push(r);
        }
        if (db.objectStoreNames.contains(PLANS)) {
          const keys = tx.objectStore(PLANS).getAllKeys();
          const values = tx.objectStore(PLANS).getAll();
          values.onsuccess = () => (out.plans = keys.result.map((k, i) => [k, values.result[i]]));
          reads.push(keys, values);
        }
        // Requests complete in order: once the last one has, all have.
        const done = () => {
          tx.abort();
          settle(out);
        };
        if (reads.length) reads[reads.length - 1].addEventListener('success', done);
        else done();
      };
      // Reached only if the database is already above our version: nothing
      // of ours to read there.
      req.onsuccess = () => {
        req.result.close();
        settle(null);
      };
      // Our own abort lands here too, after settling.
      req.onerror = () => settle(null);
    } catch {
      settle(null);
    }
  });
}

/**
 * Copy the old database's runs and plans into this one and mark the move done
 * in the same transaction, then delete the old database. The mark lives in
 * `meta`, which clearing history leaves alone: once it is set the copy never
 * runs again, so history cleared later cannot come back from an old database
 * whose delete has not gone through yet.
 *
 * The mark is read again inside the copy transaction, so a second tab that
 * read the same old runs does not write them back after the first tab's copy
 * (and a clear since). No old database sets no mark: a tab on the old build
 * may still create one, and the next load copies it then.
 */
async function moveLegacyDb(db: IDBDatabase): Promise<void> {
  const moved = await new Promise<boolean>((resolve) => {
    try {
      const r = db.transaction(META, 'readonly').objectStore(META).get(LEGACY_MOVED);
      r.onsuccess = () => resolve(r.result === true);
      r.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
  if (moved) return deleteLegacyDb();
  const read = await readLegacy();
  if (!read || read === 'none') return;
  const written = await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction([RUNS, PLANS, META], 'readwrite');
      const mark = tx.objectStore(META).get(LEGACY_MOVED);
      mark.onsuccess = () => {
        if (mark.result === true) return; // another tab copied first
        for (const run of read.runs) tx.objectStore(RUNS).put(run);
        for (const [key, plan] of read.plans) tx.objectStore(PLANS).put(plan, key);
        tx.objectStore(META).put(true, LEGACY_MOVED);
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
  // Either way the old records are in this database now: delete the old one.
  if (written) deleteLegacyDb();
}

/**
 * Not awaited, and harmless when the database is gone. Should a tab on the old
 * build hold it open, the delete waits for that tab; current history never
 * waits on it.
 */
function deleteLegacyDb(): void {
  try {
    indexedDB.deleteDatabase(LEGACY_SQL_DB_NAME);
  } catch {
    // Best effort: tried again on the next load.
  }
}

function openCurrent(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        // Version 1 had plans only; version 3 added meta.
        if (!db.objectStoreNames.contains(PLANS)) db.createObjectStore(PLANS);
        if (!db.objectStoreNames.contains(RUNS)) db.createObjectStore(RUNS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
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
