// @vitest-environment node
/**
 * DECIMAL, FLOAT and DOUBLE cells end to end: real DuckDB-WASM results, read
 * with the engine's row reader. The cell shows the value as DuckDB writes it,
 * but a FLOAT can have fewer digits.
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

describe('float cells from DuckDB', () => {
  it('writes a FLOAT as the shortest number that reads back as the same FLOAT', () => {
    expect(db.readRows(`SELECT 0.1::FLOAT, -2.5::FLOAT, 3.4e38::FLOAT, 1e-45::FLOAT`)).toEqual([
      [0.1, -2.5, 3.4e38, 1e-45],
    ]);
  });

  it('writes the shortest number where DuckDB writes every digit', () => {
    // DuckDB writes 268435616.0, the same FLOAT.
    expect(db.readRows(`SELECT 268435616::FLOAT`)).toEqual([[268435620]]);
  });

  it('writes the same FLOAT as DuckDB, with no more digits, for FLOATs of every size', () => {
    const digits = (text: string) =>
      text
        .replace(/e.*$/, '')
        .replace(/[-.]/g, '')
        .replace(/^0+|0+$/g, '').length;
    // From below the smallest normal FLOAT, 1.2e-38, to near the largest,
    // 3.4e38, and a run above 2^28, where DuckDB often writes every digit.
    const read = db.readRows(`SELECT v, v::VARCHAR FROM (
      SELECT (((i * 7_919) % 100_003 - 50_000) * pow(10, i % 70 - 40))::FLOAT FROM range(5_000) t(i)
      UNION ALL SELECT (268_435_456 + i * 16)::FLOAT FROM range(5_000) t(i)
    ) t(v)`) as [number, string][];
    const differing = read.filter(
      ([ours, duckdb]) =>
        Math.fround(ours) !== Math.fround(Number(duckdb)) || digits(String(ours)) > digits(duckdb),
    );
    expect(differing).toEqual([]);
  });

  it('hands a DOUBLE over as it is', () => {
    expect(db.readRows(`SELECT 0.1::DOUBLE, 1e300::DOUBLE, NULL::DOUBLE`)).toEqual([
      [0.1, 1e300, null],
    ]);
  });

  it('writes NaN and infinity as DuckDB does', () => {
    expectDuckDbText(
      db,
      `VALUES ('nan'::DOUBLE), ('inf'::DOUBLE), ('-inf'::DOUBLE), ('nan'::FLOAT), ('-inf'::FLOAT)`,
    );
  });
});
