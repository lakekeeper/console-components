import type { LoQERunProfile, LoQERunStats } from './runProfile';
import type { SqlConnection } from './SqlConnection';

// ── Engine Configuration ──────────────────────────────────────────────

/** A name the SQL editor can complete, with what it is. */
export interface SqlCompletionItem {
  name: string;
  kind: 'catalog' | 'schema' | 'table' | 'view' | 'column';
  /** For a column, its type, e.g. `VARCHAR`. */
  detail?: string;
}

export interface LoQEConfig {
  /** Base URL prefix for locating DuckDB WASM/worker assets (e.g. '' or '/ui') */
  baseUrlPrefix: string;
  /** Maximum number of pooled connections. Defaults to 4. */
  maxConnections?: number;
}

// ── Query Results ─────────────────────────────────────────────────────

export interface LoQEQueryResult {
  columns: string[];
  rows: any[][];
  /** Number of rows returned to JS (may be capped). */
  rowCount: number;
  /** Total rows produced by the query before truncation. */
  totalRowCount: number;
  /** True when the result was truncated to the row limit. */
  truncated: boolean;
  executionTimeMs: number;
  /** DuckDB's profile of this run; null when it could not be read. */
  profile?: LoQERunProfile | null;
}

// ── Catalog ───────────────────────────────────────────────────────────

export interface LoQECatalogConfig {
  catalogName: string;
  restUri: string;
  accessToken: string;
  projectId?: string;
  /** Re-attach even if already attached, so DuckDB re-vends fresh storage
   *  credentials (vended creds expire on a short TTL independent of the token). */
  force?: boolean;
}

export interface AttachedCatalog {
  catalogName: string;
  restUri: string;
  /** Project segment of the ATTACH prefix — falls back to `default`. */
  projectId: string;
  /** Real project id, sent as `x-project-id`; absent when the caller knew none. */
  headerProjectId?: string;
  secretName: string;
  attachedAt: number;
}

// ── Extensions ────────────────────────────────────────────────────────

export interface LoQEExtension {
  name: string;
  installed: boolean;
  loaded: boolean;
}

// ── Connection Pool ───────────────────────────────────────────────────

export interface PooledConnection {
  id: number;
  connection: SqlConnection;
  inUse: boolean;
  lastUsed: number;
}

// ── Persisted State ───────────────────────────────────────────────────

export interface LoQEHistoryEntry {
  id: string;
  sql: string;
  executedAt: number;
  durationMs: number;
  rowCount: number;
  error?: string;
  /** The LoQE query tab that ran it; absent for entries from before tabs had history. */
  tabId?: string;
  /** A name the user gave this run. */
  name?: string;
  /** What DuckDB's profiler measured; its plan is kept apart (loqeDb). */
  stats?: LoQERunStats;
  /** A run made by a LakeBI report, model or SQL view rather than typed in a LoQE tab. */
  origin?: LoQERunOrigin;
}

export interface LoQERunOrigin {
  kind: 'report' | 'model' | 'view';
  /** The report, model or view. */
  name: string;
  /** What in it ran: a visual, a measure value, a data preview… */
  label?: string;
  /** Console route back to it. */
  url?: string;
}

export interface LoQEPersistedCatalog {
  catalogName: string;
  restUri: string;
  projectId?: string;
}
