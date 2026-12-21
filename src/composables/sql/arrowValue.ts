/**
 * The value a cell holds in the result table. The array or object read from a
 * LIST, ARRAY, STRUCT or MAP becomes JSON text, which `CellValue` shows as an
 * expandable token, the same as VARIANT through `CAST(… AS JSON)`.
 */
function toPlainCellValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  // JSON has no BigInt, so a BIGINT, common in Iceberg metadata, is written as text.
  return JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v));
}

/** Arrow's type ids, the same in every apache-arrow version. */
const ARROW_FLOAT = 3;
const ARROW_BINARY = 4;
const ARROW_DECIMAL = 7;
const ARROW_DATE = 8;
const ARROW_TIME = 9;
const ARROW_TIMESTAMP = 10;
const ARROW_INTERVAL = 11;
const ARROW_LIST = 12;
const ARROW_STRUCT = 13;
const ARROW_UNION = 14;
/** Arrow's fixed-size list, which is DuckDB's ARRAY. */
const ARROW_FIXED_SIZE_LIST = 16;
const ARROW_MAP = 17;

/** Arrow's precision of a FLOAT; a DOUBLE has 2. */
const SINGLE_PRECISION = 1;

/** The parts of an Arrow type the readers use. */
interface ArrowType {
  typeId: number;
  unit?: number;
  timezone?: string | null;
  scale?: number;
  precision?: number;
  /** The index of the UNION member each type id names. */
  typeIdToChildIndex?: Record<number, number>;
  children?: readonly { name: string; type: ArrowType }[];
}

// ── Dates and times ───────────────────────────────────────────────────

const pad = (n: number | bigint, width = 2) => String(n).padStart(width, '0');

/** Ticks per second and fraction digits per Arrow time unit: s, ms, µs, ns. */
const TICKS_PER_SECOND = [1n, 1_000n, 1_000_000n, 1_000_000_000n];
const FRACTION_DIGITS = [0, 3, 6, 9];
/** Arrow's time unit for nanoseconds, an index into the two lists above. */
const NANOSECOND_UNIT = 3;

/** DuckDB's `infinity` (negated for `-infinity`): the largest DATE day count and TIMESTAMP tick count. */
const INFINITE_DAYS = 2_147_483_647;
const INFINITE_TICKS = 9_223_372_036_854_775_807n;

/** `a` divided by `b`, rounded down, and the remainder, which is never negative. */
function divMod(a: bigint, b: bigint): [bigint, bigint] {
  const rest = ((a % b) + b) % b;
  return [(a - rest) / b, rest];
}

/**
 * The whole seconds of a tick count, and the rest as `.789123` with trailing
 * zeros dropped (empty for a whole second), as DuckDB writes it.
 */
function splitSeconds(ticks: bigint, unit: number): [bigint, string] {
  const [seconds, rest] = divMod(ticks, TICKS_PER_SECOND[unit]!);
  return [seconds, rest ? `.${pad(rest, FRACTION_DIGITS[unit]).replace(/0+$/, '')}` : ''];
}

/** `12:34:56` from seconds since midnight. */
function clock(seconds: number): string {
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

/**
 * `2024-07-01` from days since 1970, in the Gregorian calendar, which DuckDB
 * also uses before 1582. The year has at least four digits; a year before 1 is
 * written as DuckDB does, `0044-03-15 (BC)` for the year -43. The steps follow
 * Howard Hinnant's `civil_from_days`, with years that start in March.
 */
function dateFromDays(days: number): string {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const dayOfEra = z - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthFromMarch = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthFromMarch + 2) / 5) + 1;
  const month = monthFromMarch < 10 ? monthFromMarch + 3 : monthFromMarch - 9;
  const year = era * 400 + yearOfEra + (month <= 2 ? 1 : 0);
  const text = `${pad(year > 0 ? year : 1 - year, 4)}-${pad(month)}-${pad(day)}`;
  return year > 0 ? text : `${text} (BC)`;
}

/**
 * Arrow hands a DATE over as milliseconds since 1970: its day count times
 * 86,400,000, which a double holds exactly, so dividing gives the day count back.
 */
function formatDate(ms: number): string {
  const days = Math.round(ms / 86_400_000);
  if (Math.abs(days) === INFINITE_DAYS) return days > 0 ? 'infinity' : '-infinity';
  return dateFromDays(days);
}

/**
 * A TIMESTAMP from its tick count, in UTC: a TIMESTAMP has no zone, and showing
 * it in the viewer's would move the wall-clock time. A column with a zone gets
 * `+00`.
 */
function formatTimestamp(ticks: bigint, unit: number, zoned: boolean): string {
  if (ticks === INFINITE_TICKS || ticks === -INFINITE_TICKS) {
    return ticks > 0n ? 'infinity' : '-infinity';
  }
  const [seconds, fraction] = splitSeconds(ticks, unit);
  const [days, secondOfDay] = divMod(seconds, 86_400n);
  const text = `${dateFromDays(Number(days))} ${clock(Number(secondOfDay))}${fraction}`;
  return zoned ? `${text}+00` : text;
}

/** Arrow hands a TIME over as a count of its unit since midnight. */
function formatTime(ticks: bigint, unit: number): string {
  const [seconds, fraction] = splitSeconds(ticks, unit);
  return clock(Number(seconds)) + fraction;
}

/**
 * An INTERVAL as DuckDB writes it, such as `1 year 2 months -3 days 04:05:06.789`.
 * A part that is zero is left out, and an interval of zero is `00:00:00`.
 */
function formatInterval(months: number, days: number, nanoseconds: bigint): string {
  const years = Math.trunc(months / 12);
  const count = (n: number, unit: string) =>
    n === 0 ? [] : [`${n} ${unit}${Math.abs(n) === 1 ? '' : 's'}`];
  const parts = [
    ...count(years, 'year'),
    ...count(months - years * 12, 'month'),
    ...count(days, 'day'),
  ];
  if (nanoseconds !== 0n || parts.length === 0) {
    const negative = nanoseconds < 0n;
    const [seconds, fraction] = splitSeconds(
      negative ? -nanoseconds : nanoseconds,
      NANOSECOND_UNIT,
    );
    parts.push(`${negative ? '-' : ''}${clock(Number(seconds))}${fraction}`);
  }
  return parts.join(' ');
}

// ── Decimals ──────────────────────────────────────────────────────────

/**
 * Arrow hands a DECIMAL over as its unscaled integer, whose `String()` is that
 * integer with its sign: 1861800 for 18618.00 at scale 2. The column's scale
 * places the decimal point.
 */
function formatDecimal(value: unknown, scale: number): string {
  const unscaled = String(value);
  if (scale === 0) return unscaled;
  const sign = unscaled.startsWith('-') ? '-' : '';
  const digits = unscaled.slice(sign.length).padStart(scale + 1, '0');
  return `${sign}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

// ── Floats and bytes ──────────────────────────────────────────────────

/** NaN and infinity as DuckDB writes them. */
const nonFinite = (value: number) => (Number.isNaN(value) ? 'nan' : value > 0 ? 'inf' : '-inf');

/**
 * A finite FLOAT as the shortest number that reads back as the same FLOAT: 0.1,
 * which as a double is 0.10000000149011612. Nine digits always read back.
 */
function shortestFloat(value: number): number {
  for (let digits = 1; ; digits++) {
    const shorter = Number(value.toPrecision(digits));
    if (Math.fround(shorter) === value) return shorter;
  }
}

/** A byte DuckDB writes as it is in a BLOB: printable ASCII except `\`, `'` and `"`. */
const isPlainByte = (byte: number) =>
  byte >= 0x20 && byte <= 0x7e && byte !== 0x5c && byte !== 0x27 && byte !== 0x22;

/** A BLOB as DuckDB writes it: `\xAA\x00ab`, each other byte as `\x` and two hex digits. */
function formatBlob(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) {
    text += isPlainByte(byte)
      ? String.fromCharCode(byte)
      : `\\x${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return text;
}

// ── Reading columns ───────────────────────────────────────────────────

/** The parts of one chunk of an Arrow vector the readers use. */
interface ArrowChunk {
  values: unknown;
  /**
   * Where the items of each LIST or MAP cell start in the chunk's child. One
   * more entry marks where the last cell ends.
   */
  valueOffsets?: ArrayLike<number> | null;
  /** Items per cell of an ARRAY. */
  stride: number;
  /** The type id of each row of a UNION. */
  typeIds?: ArrayLike<number>;
  getValid(index: number): boolean;
}

/** The parts of an Arrow vector the readers use. */
interface ArrowColumn {
  data: readonly ArrowChunk[];
  get(index: number): unknown;
  getChildAt(index: number): ArrowColumn | null;
}

/** Reads the value at an index of the column it is bound to. */
type ReadAt = (index: number) => unknown;

/** Binds a reader to one batch's column. */
type BindColumn = (column: ArrowColumn) => ReadAt;

/**
 * The chunk of a batch's column. A record batch holds each column, and each
 * child of a nested column, as one chunk, so an index into the column is an
 * index into that chunk.
 */
function onlyChunk(column: ArrowColumn): ArrowChunk {
  if (column.data.length !== 1) {
    throw new Error(`A batch column has ${column.data.length} chunks; the reader expects one.`);
  }
  return column.data[0]!;
}

/**
 * Where the items of a LIST, ARRAY or MAP cell lie in the column's child, as
 * [begin, end), or null for NULL.
 */
function itemRange(chunk: ArrowChunk, index: number): [number, number] | null {
  if (!chunk.getValid(index)) return null;
  const offsets = chunk.valueOffsets;
  return offsets
    ? [offsets[index]!, offsets[index + 1]!]
    : [index * chunk.stride, (index + 1) * chunk.stride];
}

/** Reads through Arrow's `get()`, and writes each value that is not NULL with `format`. */
function bindGet(format: (value: any) => unknown): BindColumn {
  return (column) => (index) => {
    const value = column.get(index);
    return value === null ? null : format(value);
  };
}

/**
 * How to read a column's values by its type: dates, times, intervals, decimals
 * and BLOBs as text, a LIST or ARRAY as a JavaScript array, a STRUCT or MAP as
 * an object, a UNION as the value of its member, and the values inside them the
 * same way.
 */
function binderFor(type: ArrowType): BindColumn {
  switch (type.typeId) {
    case ARROW_FLOAT: {
      const finite = type.precision === SINGLE_PRECISION ? shortestFloat : (v: number) => v;
      return bindGet((v: number) => (Number.isFinite(v) ? finite(v) : nonFinite(v)));
    }
    case ARROW_BINARY:
      // DuckDB also sends a BIT and a VARINT as bytes. They show their bytes,
      // as a BLOB does, and not their value.
      return bindGet(formatBlob);
    case ARROW_DECIMAL:
      return bindGet((v) => formatDecimal(v, type.scale!));
    case ARROW_DATE:
      return bindGet(formatDate);
    case ARROW_TIME:
      return bindGet((v) => formatTime(BigInt(v), type.unit!));
    case ARROW_TIMESTAMP: {
      // From the exact ticks: Arrow's `get()` turns them into float
      // milliseconds, which lose nanoseconds and, far from 1970, microseconds.
      const zoned = !!type.timezone;
      return (column) => {
        const chunk = onlyChunk(column);
        const ticks = chunk.values as BigInt64Array;
        return (index) =>
          chunk.getValid(index) ? formatTimestamp(ticks[index]!, type.unit!, zoned) : null;
      };
    }
    case ARROW_INTERVAL:
      // DuckDB sends months, days and nanoseconds, four 32-bit words per value.
      // The apache-arrow version in DuckDB-WASM reads one word per value, as
      // months, so the words are read here.
      return (column) => {
        const chunk = onlyChunk(column);
        const words = chunk.values as Int32Array;
        return (index) => {
          if (!chunk.getValid(index)) return null;
          const at = 4 * index;
          const nanoseconds = (BigInt(words[at + 3]!) << 32n) + BigInt(words[at + 2]! >>> 0);
          // DuckDB holds whole microseconds. Past 2,562,047 hours, their count
          // in nanoseconds overflows, and is then rarely a whole microsecond.
          if (nanoseconds % 1000n !== 0n) {
            throw new Error(
              'DuckDB cannot send an INTERVAL whose time part is longer than 2,562,047 hours. ' +
                'Cast it to VARCHAR to see it.',
            );
          }
          return formatInterval(words[at]!, words[at + 1]!, nanoseconds);
        };
      };
    case ARROW_LIST:
    case ARROW_FIXED_SIZE_LIST: {
      const bindItems = binderFor(type.children![0]!.type);
      return (column) => {
        const chunk = onlyChunk(column);
        const readItem = bindItems(column.getChildAt(0)!);
        return (index) => {
          const range = itemRange(chunk, index);
          if (!range) return null;
          const [begin, end] = range;
          return Array.from({ length: end - begin }, (_, i) => readItem(begin + i));
        };
      };
    }
    case ARROW_STRUCT: {
      const fields = type.children!.map((f) => [f.name, binderFor(f.type)] as const);
      // DuckDB leaves the fields of a tuple such as (1, 2) unnamed; it becomes an array.
      const unnamed = fields.every(([name]) => name === '');
      return (column) => {
        const chunk = onlyChunk(column);
        const readFields = fields.map(
          ([name, bind], j) => [name, bind(column.getChildAt(j)!)] as const,
        );
        return (index) => {
          if (!chunk.getValid(index)) return null;
          return unnamed
            ? readFields.map(([, read]) => read(index))
            : Object.fromEntries(readFields.map(([name, read]) => [name, read(index)]));
        };
      };
    }
    case ARROW_MAP: {
      const [bindKeys, bindValues] = type.children![0]!.type.children!.map((f) =>
        binderFor(f.type),
      );
      return (column) => {
        const chunk = onlyChunk(column);
        const entries = column.getChildAt(0)!;
        const readKey = bindKeys!(entries.getChildAt(0)!);
        const readValue = bindValues!(entries.getChildAt(1)!);
        return (index) => {
          const range = itemRange(chunk, index);
          if (!range) return null;
          const [begin, end] = range;
          // A key that is a LIST or STRUCT is named by its JSON text.
          return Object.fromEntries(
            Array.from({ length: end - begin }, (_, i) => [
              String(toPlainCellValue(readKey(begin + i))),
              readValue(begin + i),
            ]),
          );
        };
      };
    }
    case ARROW_UNION: {
      // DuckDB sends a sparse union: each member's column has a row for every
      // row of the union, and the row's type id names the member that holds
      // its value. A NULL is NULL in that member.
      const bindMembers = type.children!.map((f) => binderFor(f.type));
      return (column) => {
        const typeIds = onlyChunk(column).typeIds!;
        const readMembers = bindMembers.map((bind, j) => bind(column.getChildAt(j)!));
        return (index) => readMembers[type.typeIdToChildIndex![typeIds[index]!]!]!(index);
      };
    }
    default:
      return bindGet((v) => v);
  }
}

/** The parts of a query result the row reader uses. */
interface ArrowResult {
  schema: { fields: readonly { type: unknown }[] };
  batches: Iterable<{ numRows: number; getChildAt(index: number): ArrowColumn | null }>;
}

/**
 * The rows of a query result, as the result table shows them: each value as
 * `binderFor` reads it, with a LIST, ARRAY, STRUCT or MAP as JSON text.
 */
export function* resultRows(result: ArrowResult): Generator<unknown[]> {
  const binders = result.schema.fields.map((f) => binderFor(f.type as ArrowType));
  for (const batch of result.batches) {
    const readers = binders.map((bind, j) => bind(batch.getChildAt(j)!));
    for (let row = 0; row < batch.numRows; row++) {
      yield readers.map((read) => toPlainCellValue(read(row)));
    }
  }
}
