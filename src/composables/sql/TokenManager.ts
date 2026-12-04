import type { AsyncDuckDB } from '@duckdb/duckdb-wasm';
import { icebergSecretSql } from './icebergSecret';
import { SqlConnection } from './SqlConnection';

/**
 * TokenManager — keeps DuckDB `SECRET` objects in sync with the
 * application's OIDC access token.
 *
 * This is a plain class with no Vue dependencies so it can be used from
 * any context. The `useSqlEngine` composable wires up a Vue `watch` that
 * calls `refreshAllSecrets()` whenever the token changes.
 *
 * The `useSqlEngine` composable wires up the Vue `watch`.
 */
export class TokenManager {
  private db: AsyncDuckDB | null = null;
  private registeredSecrets = new Map<
    string,
    { catalogName: string; type: string; projectId?: string }
  >();
  private _currentToken = '';

  get currentToken(): string {
    return this._currentToken;
  }

  /** Bind the manager to a live DuckDB instance. */
  initialize(db: AsyncDuckDB, initialToken: string): void {
    this.db = db;
    this._currentToken = initialToken;
  }

  /** Track a SECRET that needs refreshing when the token rotates. */
  registerSecret(
    secretName: string,
    catalogName: string,
    type = 'iceberg',
    projectId?: string,
  ): void {
    this.registeredSecrets.set(secretName, { catalogName, type, projectId });
  }

  /** Stop tracking a SECRET (e.g. after detaching a catalog). */
  unregisterSecret(secretName: string): void {
    this.registeredSecrets.delete(secretName);
  }

  /**
   * DROP + re-CREATE every registered SECRET with the new token.
   * Called by the composable's `watch` handler.
   */
  async refreshAllSecrets(newToken: string): Promise<void> {
    if (!this.db) return;
    this._currentToken = newToken;

    if (this.registeredSecrets.size === 0) return;

    let conn;
    try {
      conn = await SqlConnection.open(this.db);

      for (const [secretName, { type, projectId }] of this.registeredSecrets) {
        try {
          await conn.query(icebergSecretSql(secretName, newToken, projectId, type));
        } catch (e) {
          console.error(`[SQL] Failed to refresh secret ${secretName}:`, e);
        }
      }
    } catch (e) {
      console.error('[SQL] Token refresh failed:', e);
    } finally {
      if (conn) {
        try {
          await conn.close();
        } catch {
          /* ignore */
        }
      }
    }
  }

  /** Release all references. */
  dispose(): void {
    this.registeredSecrets.clear();
    this.db = null;
    this._currentToken = '';
  }
}
