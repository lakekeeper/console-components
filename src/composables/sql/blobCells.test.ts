// @vitest-environment node
/**
 * BLOB cells end to end: real DuckDB-WASM results, read with the engine's row
 * reader. The cell shows the bytes as DuckDB writes them.
 */
import { afterAll, beforeAll, describe, it } from 'vitest';
import { expectDuckDbText, openTestDuckDB, type TestDuckDB } from './duckdbForTests';

let db: TestDuckDB;
beforeAll(async () => {
  db = await openTestDuckDB();
});
afterAll(() => db?.close());

describe('blob cells from DuckDB', () => {
  it('writes every byte as DuckDB does', () => {
    expectDuckDbText(db, `SELECT from_hex(printf('%02X', i)) FROM range(256) t(i)`);
  });

  it('writes a BLOB of several bytes, an empty one and NULL', () => {
    expectDuckDbText(db, `VALUES ('\\xAA\\x00a b'::BLOB), (''::BLOB), (NULL)`);
  });
});
