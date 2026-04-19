/**
 * references.ctrl.ts — Cross-references & knowledge network controller (Express 5).
 *
 * Mount prefix: /api/v1/refs
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { pgPool } from '../database.js';
import { resolveNetwork, resolveNeighbors } from '../providers/networkResolver.js';

const router = Router();

// ---- REFS for a document (incoming references) ----
router.get('/incoming/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  const result = await pgPool.query(
    `SELECT l.id AS ref_id, l.source_id, l.context, l.created_at,
            d.title AS source_title, d.slug AS source_slug
     FROM cross_refs l
     JOIN docs d ON d.id = l.source_id AND d.deleted_at IS NULL
     WHERE l.target_id = $1
     ORDER BY l.created_at DESC`,
    [id],
  );

  return res.json({ docId: id, refs: result.rows });
});

// ---- FULL NETWORK ----
router.get('/network', async (req: Request, res: Response) => {
  const { workspaceId } = req.query as { workspaceId?: string };

  if (!workspaceId) {
    return res.status(400).json({ error: 'workspaceId query parameter is required' });
  }

  const graph = await resolveNetwork(workspaceId);
  return res.json(graph);
});

// ---- NEIGHBOURHOOD NETWORK ----
router.get('/network/neighborhood/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const depth = String(req.query.depth ?? '2');

  const depthNum = Math.max(1, Math.min(5, Number(depth)));
  const graph = await resolveNeighbors(id, depthNum);
  return res.json(graph);
});

export default router;
