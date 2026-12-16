/**
 * DuckDB-WASM 1.33.x logs sync-XHR request headers directly, bypassing LogLevel.
 * Filter those messages in the worker before loading DuckDB so S3 credentials
 * never reach the browser console. Other logging stays available for debugging.
 */
export function createWorkerBootstrap(workerUrl: string): string {
  return `
    {
      const log = console.log.bind(console);
      console.log = (...args) => {
        if (args[0] === 'HEAD' && args.length === 3) return;
        log(...args);
      };
    }
    // DuckDB-Wasm URL-encodes quoted ETags. Restore only encoded If-Match
    // values in this worker until duckdb/duckdb-wasm#2297 ships.
    {
      const setHeader = XMLHttpRequest.prototype.setRequestHeader;
      XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
        if (name.toLowerCase() === 'if-match' && /^%22.*%22$/.test(value)) {
          value = decodeURI(value);
        }
        return setHeader.call(this, name, value);
      };
    }
    importScripts(${JSON.stringify(workerUrl)});
  `;
}
