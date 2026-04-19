/**
 * database.ts — PostgreSQL and Redis connection layer for WikiLive.
 *
 * Exports:
 *   pgPool    — shared pg Pool instance
 *   runQuery  — convenience single-query helper
 *   acquireClient — get a dedicated client (for transactions)
 *   redisClient   — lazy-connecting Redis wrapper
 *   shutdown       — tear down all connections gracefully
 */

import pg from 'pg';
import { createClient, type RedisClientType } from 'redis';

const { Pool } = pg;

// ---- PostgreSQL --------------------------------------------------------

export const pgPool = new Pool({
  host: process.env.PG_HOST ?? 'localhost',
  port: Number(process.env.PG_PORT ?? 5432),
  database: process.env.PG_DATABASE ?? 'wikilive',
  user: process.env.PG_USER ?? 'postgres',
  password: process.env.PG_PASSWORD ?? 'postgres',
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pgPool.on('error', (err) => {
  console.error('[pg] Unexpected pool error:', err);
});

/** Run a single parameterised query against the pool. */
export async function runQuery<T extends pg.QueryResultRow = any>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pgPool.query<T>(text, params);
}

/** Acquire a dedicated client — caller must release it after use. */
export async function acquireClient(): Promise<pg.PoolClient> {
  return pgPool.connect();
}

// ---- Redis -------------------------------------------------------------

let _redis: RedisClientType | null = null;
let _redisGaveUp = false;

/**
 * Returns the shared Redis client, connecting on first call.
 * Throws if Redis proved unreachable after retries.
 */
export async function redisClient(): Promise<RedisClientType> {
  if (_redisGaveUp) throw new Error('Redis unavailable');
  if (_redis && _redis.isOpen) return _redis;

  _redis = createClient({
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
    socket: {
      connectTimeout: 3000,
      reconnectStrategy: (attempts) => {
        if (attempts > 2) {
          _redisGaveUp = true;
          return new Error('Redis not available, giving up');
        }
        return 1000;
      },
    },
  });

  _redis.on('error', () => {
    // Suppress repeated error logs
  });

  await _redis.connect();
  return _redis;
}

// ---- Shutdown ----------------------------------------------------------

/** Close both PG pool and Redis client. */
export async function shutdown(): Promise<void> {
  await pgPool.end();
  if (_redis?.isOpen) {
    await _redis.quit();
  }
}
