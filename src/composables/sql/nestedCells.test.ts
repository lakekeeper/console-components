// @vitest-environment node
/**
 * LIST, ARRAY, STRUCT, MAP and UNION cells end to end: real DuckDB-WASM
 * results, read with the engine's row reader. The values inside are written as
 * at the top level, and the cell becomes JSON text. A UNION shows the value of
 * its member.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectDuckDbText, openTestDuckDB, type TestDuckDB } from './duckdbForTests';

let db: TestDuckDB;
beforeAll(async () => {
  db = await openTestDuckDB();
});
afterAll(() => db?.close());

describe('nested cells from DuckDB', () => {
  it('writes the decimals in a list', () => {
    expect(db.readRows(`SELECT [1.25::DECIMAL(10,2), -2.50::DECIMAL(10,2), NULL]`)).toEqual([
      ['["1.25","-2.50",null]'],
    ]);
  });

  it('writes dates, times, timestamps and decimals in a struct', () => {
    expect(
      db.readRows(`SELECT {
        'd': DATE '2024-07-01',
        't': TIMESTAMP '2024-07-01 12:34:56.789123',
        'tz': TIMESTAMPTZ '2024-07-01 12:00:00+02',
        'tm': TIME '12:34:56.5',
        'x': 3.50::DECIMAL(10,2),
        'h': 7::HUGEINT,
        'b': 5::BIGINT}`),
    ).toEqual([
      [
        '{"d":"2024-07-01","t":"2024-07-01 12:34:56.789123","tz":"2024-07-01 10:00:00+00",' +
          '"tm":"12:34:56.5","x":"3.50","h":"7","b":"5"}',
      ],
    ]);
  });

  it('writes the keys and values of a map', () => {
    expect(
      db.readRows(
        `SELECT MAP {'k': 4.75::DECIMAL(10,2)}, MAP {DATE '2024-07-01': 1}, MAP {}::MAP(VARCHAR, INTEGER)`,
      ),
    ).toEqual([['{"k":"4.75"}', '{"2024-07-01":1}', '{}']]);
  });

  it('finds the items of each row of an ARRAY', () => {
    expect(
      db.readRows(
        `SELECT a::DECIMAL(4,1)[2] FROM (VALUES ([0.0, 0.5]), (NULL), ([2.0, 2.5])) t(a)`,
      ),
    ).toEqual([['["0.0","0.5"]'], [null], ['["2.0","2.5"]']]);
  });

  it('writes the unnamed fields of a tuple as an array', () => {
    expect(db.readRows(`SELECT (1, 2), list_zip([1, 2], ['a', 'b'])`)).toEqual([
      ['[1,2]', '[[1,"a"],[2,"b"]]'],
    ]);
  });

  it('names a map entry whose key is a list or struct by the key’s JSON text', () => {
    expect(
      db.readRows(`SELECT MAP {[1, 2]: 'a', [3]: 'b'}, MAP {{'x': 1}: 'a', {'x': 2}: 'b'}`),
    ).toEqual([['{"[1,2]":"a","[3]":"b"}', '{"{\\"x\\":1}":"a","{\\"x\\":2}":"b"}']]);
  });

  it('writes infinite and BC dates and nanosecond times inside a list', () => {
    expect(
      db.readRows(
        `SELECT [DATE 'infinity', DATE '0044-03-15 (BC)'], [TIME_NS '12:34:56.123456789']`,
      ),
    ).toEqual([['["infinity","0044-03-15 (BC)"]', '["12:34:56.123456789"]']]);
  });

  it('keeps all nine digits of a TIMESTAMP_NS deep inside', () => {
    expect(db.readRows(`SELECT [{'a': [TIMESTAMP_NS '2026-09-08 12:30:45.123456789']}]`)).toEqual([
      ['[{"a":["2026-09-08 12:30:45.123456789"]}]'],
    ]);
  });

  it('passes NULL through at every level', () => {
    expect(
      db.readRows(`SELECT
        CASE WHEN i = 0 THEN NULL ELSE {'a': i, 'd': NULL::DATE} END,
        CASE WHEN i = 0 THEN NULL ELSE [i::DECIMAL(4,1)] END,
        CASE WHEN i = 0 THEN NULL ELSE MAP {'k': i::DECIMAL(4,1)} END,
        []::INTEGER[]
        FROM range(2) t(i)`),
    ).toEqual([
      [null, null, null, '[]'],
      ['{"a":"1","d":null}', '["1.0"]', '{"k":"1.0"}', '[]'],
    ]);
  });

  it('writes intervals, BLOBs and FLOATs inside a list', () => {
    expect(
      db.readRows(`SELECT [INTERVAL '1 day', INTERVAL '1 month 00:00:00.5'],
        ['\\xAA\\x00a'::BLOB, 'hi'::BLOB], [0.1::FLOAT]`),
    ).toEqual([['["1 day","1 month 00:00:00.5"]', '["\\\\xAA\\\\x00a","hi"]', '[0.1]']]);
  });

  it('writes NaN and infinity inside a list as DuckDB does', () => {
    expect(db.readRows(`SELECT ['nan'::DOUBLE, 'inf'::DOUBLE, '-inf'::DOUBLE, 0.5]`)).toEqual([
      ['["nan","inf","-inf",0.5]'],
    ]);
  });

  it('writes a union as the value of its member', () => {
    const union = 'UNION(n DECIMAL(4,1), s VARCHAR, d DATE)';
    expectDuckDbText(
      db,
      `VALUES (union_value(n := 1.5)::${union}), ('x'::${union}),
        (DATE '2024-01-02'::${union}), (NULL::${union})`,
    );
    expect(db.readRows(`SELECT [union_value(n := 2.5)::${union}, 'x'::${union}]`)).toEqual([
      ['["2.5","x"]'],
    ]);
  });

  it('hands every cell over as a primitive', () => {
    // Vue's reactive() throws on an Arrow row.
    const cells = db
      .readRows(
        `SELECT [1], {'a': [2]}, MAP {1: {'b': 3}}, [1, 2]::INTEGER[2], (1, 'a'),
          union_value(n := 1)::UNION(n INTEGER, s VARCHAR), 'x'::BLOB, INTERVAL '1 day'`,
      )
      .flat();
    expect(cells.filter((cell) => typeof cell === 'object')).toEqual([]);
  });

  it('finds the items of each row, in every batch', () => {
    // Enough rows for DuckDB to send more than one batch.
    const rows = db.readRows(
      `SELECT [i::DECIMAL(10,1), -i::DECIMAL(10,1)], MAP {i: i::DECIMAL(10,1)} FROM range(3000) t(i)`,
    );
    expect(rows).toHaveLength(3000);
    expect(rows[1]).toEqual(['["1.0","-1.0"]', '{"1":"1.0"}']);
    expect(rows[2999]).toEqual(['["2999.0","-2999.0"]', '{"2999":"2999.0"}']);
  });
});
