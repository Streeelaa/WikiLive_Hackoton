/**
 * blueprints.ctrl.ts — Blueprint (template) CRUD controller (Express 5).
 *
 * Mount prefix: /api/v1/blueprints
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { nanoid } from 'nanoid';
import { pgPool } from '../database.js';

interface CreateBlueprintBody {
  workspaceId: string;
  name: string;
  description?: string;
  content?: Record<string, unknown>;
  variables?: Array<{ name: string; type: string; default?: string }>;
}

const router = Router();

// ---- LIST blueprints ----
router.get('/', async (req: Request, res: Response) => {
  const { workspaceId } = req.query as { workspaceId?: string };

  if (!workspaceId) {
    const result = await pgPool.query(
      'SELECT * FROM wiki_templates ORDER BY name ASC',
    );
    return res.json({ data: result.rows });
  }

  const result = await pgPool.query(
    'SELECT * FROM wiki_templates WHERE space_id = $1 ORDER BY name ASC',
    [workspaceId],
  );
  return res.json({ data: result.rows });
});

// ---- CREATE blueprint ----
router.post('/', async (req: Request, res: Response) => {
  const body = req.body as CreateBlueprintBody;
  const { workspaceId, name, description = '', content = {}, variables = [] } = body;

  if (!workspaceId || !name) {
    return res.status(400).json({ error: 'workspaceId and name are required' });
  }

  const id = nanoid();

  await pgPool.query(
    `INSERT INTO wiki_templates (id, space_id, name, description, content, variables, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, workspaceId, name, description, JSON.stringify(content), JSON.stringify(variables), req.user.id],
  );

  const result = await pgPool.query('SELECT * FROM wiki_templates WHERE id = $1', [id]);
  return res.status(201).json(result.rows[0]);
});

// ---- GET blueprint by id ----
router.get('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  const result = await pgPool.query('SELECT * FROM wiki_templates WHERE id = $1', [id]);
  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Blueprint not found' });
  }

  return res.json(result.rows[0]);
});

export default router;
