/**
 * A real DuckDB-WASM engine for tests (Node, blocking API): runs the SQL the
 * app generates and hands back the Arrow results the app reads. Test-only —
 * not exported from the library.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Table } from 'apache-arrow';
import { expect } from 'vitest';
import { resultRows } from './arrowValue';

const require = createRequire(import.meta.url);

export interface TestDuckDB {
  query(text: string): Table;
  /** The rows of the result, read with SqlEngine's row reader. */
  readRows(text: string): unknown[][];
  close(): void;
}

export async function openTestDuckDB(): Promise<TestDuckDB> {
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs');
  const dist = path.dirname(require.resolve('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm'));
  const db = await duckdb.createDuckDB(
    {
      mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm'), mainWorker: '' },
      eh: { mainModule: path.join(dist, 'duckdb-eh.wasm'), mainWorker: '' },
    },
    new duckdb.VoidLogger(),
    duckdb.NODE_RUNTIME,
  );
  await db.instantiate();
  db.open({});
  const conn = db.connect();
  const query = (text: string) => conn.query(text) as Table;
  return {
    query,
    readRows: (text: string) => [...resultRows(query(text))],
    close: () => {
      conn.close();
      db.reset();
    },
  };
}

/** Each value of the one-column `rows` reads the same as DuckDB's own text for it. */
export function expectDuckDbText(db: TestDuckDB, rows: string) {
  const read = db.readRows(`SELECT v, v::VARCHAR FROM (${rows}) t(v)`);
  expect(read.map(([ours]) => ours)).toEqual(read.map(([, duckdb]) => duckdb));
}
