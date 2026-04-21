import * as duckdb from '@duckdb/duckdb-wasm';
import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';

let dbPromise: Promise<AsyncDuckDB> | null = null;

async function bootstrap(): Promise<AsyncDuckDB> {
  const JSDELIVR = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
  const worker_url = URL.createObjectURL(
    new Blob([`importScripts("${JSDELIVR.mainWorker!}");`], { type: 'text/javascript' }),
  );
  const worker = new Worker(worker_url);
  const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
  const db = new duckdb.AsyncDuckDB(logger, worker);
  await db.instantiate(JSDELIVR.mainModule, JSDELIVR.pthreadWorker);
  URL.revokeObjectURL(worker_url);
  return db;
}

export function getDB(): Promise<AsyncDuckDB> {
  if (!dbPromise) dbPromise = bootstrap();
  return dbPromise;
}

let connPromise: Promise<AsyncDuckDBConnection> | null = null;
export function getConn(): Promise<AsyncDuckDBConnection> {
  if (!connPromise)
    connPromise = getDB().then(async (db) => {
      const c = await db.connect();
      await c.query('SET enable_progress_bar = false');
      // Force deterministic row order. DuckDB parallelizes scans by default,
      // which makes `row_number() OVER ()` (no ORDER BY) non-deterministic —
      // catastrophic for position-based ops like dropRows/promoteHeader.
      // We run in a browser Web Worker that is itself single-threaded, so this
      // costs nothing practical.
      await c.query('SET threads = 1');
      await c.query('SET preserve_insertion_order = true');
      return c;
    });
  return connPromise;
}

export async function resetConn(): Promise<void> {
  if (connPromise) {
    const c = await connPromise;
    await c.close();
  }
  connPromise = null;
}
