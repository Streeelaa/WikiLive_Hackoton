/**
 * index.ts — Express entry-point for the WikiLive backend.
 *
 * - Express 5 with JSON body parsing and CORS
 * - Socket.IO for real-time presence (shares the HTTP server)
 * - PostgreSQL + Redis connectivity checks at startup
 * - Graceful shutdown on SIGINT / SIGTERM
 */

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { pgPool, redisClient, shutdown } from './database.js';
import { sessionGuard } from './guards/session.js';
import { initAwareness } from './realtime/awareness.js';

// Controller modules
import documentsCtrl from './controllers/documents.ctrl.js';
import referencesCtrl from './controllers/references.ctrl.js';
import searchCtrl from './controllers/search.ctrl.js';
import bindingsCtrl from './controllers/bindings.ctrl.js';
import expressionsCtrl from './controllers/expressions.ctrl.js';
import blueprintsCtrl from './controllers/blueprints.ctrl.js';
import discussionsCtrl from './controllers/discussions.ctrl.js';
import sheetsCtrl from './controllers/sheets.ctrl.js';
import assistantCtrl from './controllers/assistant.ctrl.js';

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';

async function bootstrap(): Promise<void> {
  const app = express();
  const httpServer = createServer(app);

  /* ── Global middleware ── */
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());
  app.use(sessionGuard);

  /* ── Health endpoint ── */
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  /* ── Mount controller groups ── */
  app.use('/api/v1/docs', documentsCtrl);
  app.use('/api/v1/refs', referencesCtrl);
  app.use('/api/v1/search', searchCtrl);
  app.use('/api/v1/bindings', bindingsCtrl);
  app.use('/api/v1/expressions', expressionsCtrl);
  app.use('/api/v1/blueprints', blueprintsCtrl);
  app.use('/api/v1/discussions', discussionsCtrl);
  app.use('/api/v1/sheets', sheetsCtrl);
  app.use('/api/v1/assistant', assistantCtrl);

  /* ── Verify PostgreSQL connection ── */
  try {
    const pgResult = await pgPool.query('SELECT 1 AS ok');
    console.log('[boot] PostgreSQL connected:', pgResult.rows[0]);
    await pgPool.query('ALTER TABLE docs ADD COLUMN IF NOT EXISTS parent_id TEXT');
    await pgPool.query('CREATE INDEX IF NOT EXISTS idx_docs_parent ON docs (parent_id) WHERE deleted_at IS NULL');
  } catch (err) {
    console.warn('[boot] PostgreSQL not available — starting anyway:', (err as Error).message);
  }

  /* ── Connect Redis (best-effort) ── */
  try {
    const redis = await redisClient();
    await redis.ping();
    console.log('[boot] Redis connected');
  } catch (err) {
    console.warn('[boot] Redis not available — starting without cache:', (err as Error).message);
  }

  /* ── Socket.IO presence layer ── */
  const io = initAwareness(httpServer);
  console.log('[boot] Socket.IO presence initialised');

  /* ── Start listening ── */
  httpServer.listen(PORT, HOST, () => {
    console.log(`[boot] WikiLive backend listening on http://${HOST}:${PORT}`);
  });

  /* ── Graceful shutdown ── */
  const teardown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down...`);
    io.close();
    httpServer.close();
    await shutdown();
    process.exit(0);
  };

  process.on('SIGINT', () => teardown('SIGINT'));
  process.on('SIGTERM', () => teardown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
