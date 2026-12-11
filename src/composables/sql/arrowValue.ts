/**
 * The value a cell holds in the result table. An object becomes JSON text,
 * which `CellValue` shows as an expandable token, the same as VARIANT through
 * `CAST(… AS JSON)`. A UNION is read through Arrow's `get()`, which can hand
 * over an Arrow row. As text, the row stays out of Vue's `reactive()`, which
 * throws on it: the row is a `Proxy` whose `isExtensible` trap does not match
 * its target.
 */
export function toPlainCellValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;

  // Primitives, including bigint, are already safe.
  if (typeof value !== 'object') return value;

  // Binary is not a proxy, so it stays as it is.
  if (ArrayBuffer.isView(value)) return value;

  return toJsonText(value);
}

function toJsonText(value: object): string {
  try {
    // JSON has no BigInt, and i64 columns are common in Iceberg metadata, so a
    // BigInt is written as text. An Arrow row writes itself through its toJSON.
    return JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v));
  } catch {
    // A shape we cannot serialise is still better shown than crashing.
    return String(value);
  }
}

/** Arrow's type ids, the same in every apache-arrow version. */
const ARROW_DECIMAL = 7;
const ARROW_DATE = 8;
const ARROW_TIME = 9;
const ARROW_TIMESTAMP = 10;
const ARROW_LIST = 12;
const ARROW_STRUCT = 13;
/** Arrow's fixed-size list, which is DuckDB's ARRAY. */
const ARROW_FIXED_SIZE_LIST = 16;
const ARROW_MAP = 17;

/** The parts of an Arrow type the readers use. */
interface ArrowType {
  typeId: number;
  unit?: number;
  timezone?: string | null;
  scale?: number;
  children?: readonly { name: string; type: ArrowType }[];
}

// ── Dates and times ───────────────────────────────────────────────────

const pad = (n: number | bigint, width = 2) => String(n).padStart(width, '0');

/** Ticks per second and fraction digits per Arrow time unit: s, ms, µs, ns. */
const TICKS_PER_SECOND = [1n, 1_000n, 1_000_000n, 1_000_000_000n];
const FRACTION_DIGITS = [0, 3, 6, 9];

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
 * How to read a column's values by its type: dates, times and decimals as text,
 * a LIST or ARRAY as a JavaScript array, a STRUCT or MAP as an object, and the
 * values inside them the same way.
 */
function binderFor(type: ArrowType): BindColumn {
  switch (type.typeId) {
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
