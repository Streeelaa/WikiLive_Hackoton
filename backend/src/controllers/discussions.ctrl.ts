/**
 * discussions.ctrl.ts — Inline discussions (comments) controller (Express 5).
 *
 * Mount prefix: /api/v1/discussions
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { nanoid } from 'nanoid';
import { pgPool } from '../database.js';

interface CreateDiscussionBody {
  content: string;
  body?: string;
  quote?: string;
  excerpt?: string;
  fromPos?: number;
  startPos?: number;
  toPos?: number;
  endPos?: number;
  parentId?: string;
}

interface UpdateDiscussionBody {
  content: string;
}

const router = Router();
const DISCUSSION_SELECT = `
  SELECT
    id AS "noteId",
    document_id AS "docId",
    author_id AS "authorId",
    author_name AS "authorName",
    content AS "body",
    quote AS "excerpt",
    from_pos AS "startPos",
    to_pos AS "endPos",
    resolved AS "settled",
    resolved_by AS "settledBy",
    resolved_at AS "settledAt",
    parent_id AS "parentNoteId",
    created_at AS "createdAt",
    updated_at AS "updatedAt"
  FROM discussions
`;

// ---- LIST discussions for a document ----
router.get('/doc/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { resolved } = req.query as { resolved?: string };

  let sql = `${DISCUSSION_SELECT} WHERE document_id = $1`;
  const params: any[] = [id];

  if (resolved === 'false') {
    sql += ` AND resolved = false`;
  } else if (resolved === 'true') {
    sql += ` AND resolved = true`;
  }

  sql += ` ORDER BY created_at ASC`;

  const result = await pgPool.query(sql, params);
  return res.json({ data: result.rows });
});

// ---- CREATE discussion ----
router.post('/doc/:id', async (req: Request, res: Response) => {
  const { id: docId } = req.params;
  const body = req.body as CreateDiscussionBody;
  const content = body.content ?? body.body ?? '';
  const quote = body.quote ?? body.excerpt ?? '';
  const fromPos = body.fromPos ?? body.startPos ?? 0;
  const toPos = body.toPos ?? body.endPos ?? 0;
  const { parentId } = body;

  if (!content) {
    return res.status(400).json({ error: 'content is required' });
  }

  const id = nanoid();
  const authorId = req.user.id;
  const authorName = req.user.name || 'Anonymous';

  await pgPool.query(
    `INSERT INTO discussions (id, document_id, author_id, author_name, content, quote, from_pos, to_pos, parent_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [id, docId, authorId, authorName, content, quote, fromPos, toPos, parentId || null],
  );

  const result = await pgPool.query(`${DISCUSSION_SELECT} WHERE id = $1`, [id]);
  return res.status(201).json(result.rows[0]);
});

// ---- UPDATE discussion ----
router.patch('/:discussionId', async (req: Request, res: Response) => {
  const { discussionId } = req.params;
  const body = req.body as UpdateDiscussionBody;

  if (!body.content) {
    return res.status(400).json({ error: 'content is required' });
  }

  const result = await pgPool.query(
    `UPDATE discussions SET content = $1 WHERE id = $2 RETURNING *`,
    [body.content, discussionId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Discussion not found' });
  }

  return res.json(result.rows[0]);
});

// ---- RESOLVE discussion ----
async function resolveDiscussion(req: Request, res: Response) {
  const { discussionId } = req.params;

  const result = await pgPool.query(
    `UPDATE discussions SET resolved = true, resolved_by = $1, resolved_at = now()
     WHERE id = $2 RETURNING id AS "noteId"`,
    [req.user.id, discussionId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Discussion not found' });
  }

  return res.json(result.rows[0]);
}

router.post('/:discussionId/resolve', resolveDiscussion);
router.post('/:discussionId/settle', resolveDiscussion);

// ---- DELETE discussion ----
router.delete('/:discussionId', async (req: Request, res: Response) => {
  const { discussionId } = req.params;

  const result = await pgPool.query(
    `DELETE FROM discussions WHERE id = $1 RETURNING id`,
    [discussionId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Discussion not found' });
  }

  return res.json({ success: true });
});

export default router;
