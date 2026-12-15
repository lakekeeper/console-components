// @vitest-environment node
/**
 * Date, time, timestamp and interval cells end to end: real DuckDB-WASM
 * results, read with the engine's row reader. Each value is written as DuckDB
 * writes it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectDuckDbText, openTestDuckDB, type TestDuckDB } from './duckdbForTests';

let db: TestDuckDB;
beforeAll(async () => {
  db = await openTestDuckDB();
});
afterAll(() => db?.close());

describe('date cells from DuckDB', () => {
  it('writes dates as DuckDB does, across its whole range', () => {
    // Steps of about 660 years, from 5,877,172 BC to 5,880,449.
    expectDuckDbText(
      db,
      `SELECT DATE '1970-01-01' + (i * 241_271)::INTEGER FROM range(-8_900, 8_900) t(i)`,
    );
  });

  it('writes infinity and years before 1 as DuckDB does', () => {
    expectDuckDbText(
      db,
      `VALUES (DATE 'infinity'), (DATE '-infinity'), (DATE '0044-03-15 (BC)'), (DATE '0001-01-01')`,
    );
  });
});

describe('time cells from DuckDB', () => {
  it('writes times as DuckDB does, to the nanosecond', () => {
    expectDuckDbText(db, `VALUES (TIME '00:00:00'), (TIME '12:34:56.5'), (TIME '24:00:00')`);
    expectDuckDbText(db, `VALUES (TIME_NS '12:34:56.123456789')`);
  });
});

describe('interval cells from DuckDB', () => {
  it('writes intervals as DuckDB does', () => {
    expectDuckDbText(
      db,
      `VALUES (INTERVAL '1 day'), (INTERVAL '-1 day'), (INTERVAL '1 month'), (INTERVAL '1 year'),
        (INTERVAL '1 year 2 months 3 days 04:05:06.789'), (INTERVAL '-1 day 00:00:01'),
        (INTERVAL '-00:00:00.000001'), (INTERVAL '0 seconds'), (INTERVAL '1000 hours'), (NULL)`,
    );
  });

  it('refuses an interval whose time part DuckDB cannot send', () => {
    expect(() => db.readRows(`SELECT to_hours(3_000_000)`)).toThrow(
      'DuckDB cannot send an INTERVAL whose time part is longer than 2,562,047 hours.',
    );
  });

  it('writes the difference of two timestamps', () => {
    expect(
      db.readRows(`SELECT TIMESTAMP '2024-01-01' - TIMESTAMP '1000-01-01 00:00:00.5'`),
    ).toEqual([['374007 days 23:59:59.5']]);
  });

  it('writes each part with its sign, across wide ranges', () => {
    // Months, days and microseconds that each run from negative to positive
    // at their own pace, so every mix of signs and of zero parts shows up. The
    // time part stays within the 292 years DuckDB can send as nanoseconds.
    expectDuckDbText(
      db,
      `SELECT to_months((i % 37 - 18) * 7) + to_days((i % 23 - 11) * 1_234)
        + to_microseconds((i - 1_000) * 4_567_891_234_567)
        FROM range(2_000) t(i)`,
    );
  });
});

describe('timestamp cells from DuckDB', () => {
  it('keeps all nine digits of a TIMESTAMP_NS', () => {
    expect(db.readRows(`SELECT TIMESTAMP_NS '2026-09-08 12:30:45.123456789'`)).toEqual([
      ['2026-09-08 12:30:45.123456789'],
    ]);
  });

  it('keeps nanosecond bounds DuckDB can write', () => {
    expect(
      db.readRows(`SELECT * FROM (VALUES
        (TIMESTAMP_NS '1678-01-01 00:00:00'),
        (TIMESTAMP_NS '2262-04-11 23:47:16.854775806')) t(v)`),
    ).toEqual([['1678-01-01 00:00:00'], ['2262-04-11 23:47:16.854775806']]);
  });

  it('keeps microseconds at the ends of the calendar', () => {
    // get() rounds the first to 10000-01-01 00:00:00.
    expect(
      db.readRows(`SELECT * FROM (VALUES
        (TIMESTAMP '9999-12-31 23:59:59.999999'),
        (TIMESTAMP '0001-01-01 00:00:00.000001'),
        (TIMESTAMP '1969-12-31 23:59:59.5')) t(v)`),
    ).toEqual([
      ['9999-12-31 23:59:59.999999'],
      ['0001-01-01 00:00:00.000001'],
      ['1969-12-31 23:59:59.5'],
    ]);
  });

  it('writes a TIMESTAMPTZ as its instant in UTC', () => {
    expect(
      db.readRows(`SELECT * FROM (VALUES
        (TIMESTAMPTZ '2026-09-08 12:30:45.123456+02'),
        (TIMESTAMPTZ '2026-09-08 12:30:45.123456-04'),
        (TIMESTAMPTZ '2026-09-08 12:30:45.123456+05:30')) t(v)`),
    ).toEqual([
      ['2026-09-08 10:30:45.123456+00'],
      ['2026-09-08 16:30:45.123456+00'],
      ['2026-09-08 07:00:45.123456+00'],
    ]);
  });

  it('passes NULL through and leaves other columns to their own readers', () => {
    expect(
      db.readRows(`SELECT * FROM (VALUES
        (NULL::TIMESTAMP_NS, DATE '2024-07-01', 42, {'a': 1})) t(ts, d, i, s)`),
    ).toEqual([[null, '2024-07-01', 42, '{"a":1}']]);
  });

  it('matches DuckDB’s own text for each unit', () => {
    expectDuckDbText(db, `VALUES (TIMESTAMP_S '2024-07-01 12:34:56')`);
    expectDuckDbText(db, `VALUES (TIMESTAMP_MS '2024-07-01 12:34:56.789')`);
    expectDuckDbText(db, `VALUES (TIMESTAMP '2024-07-01 12:34:56.789123')`);
    expectDuckDbText(db, `VALUES (TIMESTAMP_NS '2024-07-01 12:34:56.789123456')`);
  });

  it('writes timestamps as DuckDB does, across its whole range', () => {
    // Steps of about 64 years with an odd microsecond, from 287,508 BC to 291,446.
    expectDuckDbText(
      db,
      `SELECT make_timestamp(i * 2_030_000_000_123_457) FROM range(-4_500, 4_501) t(i)`,
    );
    // Steps of about 23 days with an odd nanosecond, across all of TIMESTAMP_NS: 1680 to 2259.
    expectDuckDbText(
      db,
      `SELECT make_timestamp_ns(i * 2_030_000_000_123_457) FROM range(-4_500, 4_501) t(i)`,
    );
  });

  it('writes infinity and years before 1 as DuckDB does', () => {
    expectDuckDbText(
      db,
      `VALUES (TIMESTAMP 'infinity'), (TIMESTAMP '-infinity'), (TIMESTAMP '0044-03-15 (BC) 12:00:00.5')`,
    );
    expectDuckDbText(
      db,
      `VALUES (TIMESTAMPTZ 'infinity'), (TIMESTAMPTZ '0044-03-15 (BC) 12:00:00+00')`,
    );
    expectDuckDbText(db, `VALUES (TIMESTAMP_NS 'infinity'), (TIMESTAMP_NS '-infinity')`);
  });
});
