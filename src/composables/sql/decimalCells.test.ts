// @vitest-environment node
/**
 * DECIMAL cells end to end: real DuckDB-WASM results, read with the engine's
 * row reader. Arrow hands a DECIMAL over as its unscaled integer; the cell
 * shows the value as DuckDB writes it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectDuckDbText, openTestDuckDB, type TestDuckDB } from './duckdbForTests';

let db: TestDuckDB;
beforeAll(async () => {
  db = await openTestDuckDB();
});
afterAll(() => db?.close());

describe('decimal cells from DuckDB', () => {
  it('places the decimal point by the column scale', () => {
    expect(
      db.readRows(`SELECT
        CAST(18618 AS DECIMAL(38,2)),
        CAST(12.5 AS DECIMAL(9,1)),
        CAST(0.05 AS DECIMAL(18,4)),
        CAST(42 AS DECIMAL(10,0))`),
    ).toEqual([['18618.00', '12.5', '0.0500', '42']]);
  });

  it('keeps the sign of negative values', () => {
    expect(
      db.readRows(`SELECT
        CAST(-0.05 AS DECIMAL(9,2)),
        CAST(-12.5 AS DECIMAL(4,1)),
        CAST(-7 AS DECIMAL(10,0))`),
    ).toEqual([['-0.05', '-12.5', '-7']]);
  });

  it('keeps all 38 digits', () => {
    expect(
      db.readRows(`SELECT
        CAST('12345678901234567890123456.789012345678' AS DECIMAL(38,12)),
        CAST('-99999999999999999999999999.999999999999' AS DECIMAL(38,12))`),
    ).toEqual([
      ['12345678901234567890123456.789012345678', '-99999999999999999999999999.999999999999'],
    ]);
  });

  it('reads the sum of a DECIMAL column', () => {
    expect(
      db.readRows(`SELECT sum(x) FROM (VALUES (1.25::DECIMAL(10,2)), (2.50::DECIMAL(10,2))) t(x)`),
    ).toEqual([['3.75']]);
  });

  it('shows a HUGEINT, which DuckDB hands over as a DECIMAL of scale 0', () => {
    expect(db.readRows(`SELECT sum(i), 1::HUGEINT FROM range(10) t(i)`)).toEqual([['45', '1']]);
  });

  it('passes NULL through', () => {
    expect(db.readRows(`SELECT NULL::DECIMAL(10,2)`)).toEqual([[null]]);
  });

  it('matches DuckDB’s own text', () => {
    expectDuckDbText(
      db,
      `VALUES (CAST(-1234.5 AS DECIMAL(12,3))), (CAST(0.007 AS DECIMAL(12,3))), (CAST(42 AS DECIMAL(12,3)))`,
    );
  });
});
