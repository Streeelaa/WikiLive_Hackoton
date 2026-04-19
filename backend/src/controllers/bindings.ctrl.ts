/**
 * bindings.ctrl.ts — Bind documents to sheet records & auto-generate from blueprints (Express 5).
 *
 * Mount prefix: /api/v1/bindings
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { nanoid } from 'nanoid';
import { pgPool } from '../database.js';
import { scanText } from '../providers/contentScanner.js';

interface BindBody {
  docId: string;
  sheetId: string;
  recordId: string;
}

interface AutoGenerateBody {
  workspaceId: string;
  blueprintId: string;
  sheetId: string;
  recordId: string;
  /** Key-value map to substitute blueprint variables. */
  variables?: Record<string, string>;
}

const router = Router();

// ---- BIND doc to sheet record ----
router.post('/', async (req: Request, res: Response) => {
  const { docId, sheetId, recordId } = req.body as BindBody;

  if (!docId || !sheetId || !recordId) {
    return res.status(400).json({ error: 'docId, sheetId, and recordId are required' });
  }

  const result = await pgPool.query(
    `UPDATE docs
     SET table_id = $1, record_id = $2, updated_by = $3
     WHERE id = $4 AND deleted_at IS NULL
     RETURNING id, table_id, record_id`,
    [sheetId, recordId, req.user.id, docId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Document not found' });
  }

  return res.json(result.rows[0]);
});

// ---- GET doc by sheet record ----
router.get('/by-record/:sheetId/:recordId', async (req: Request, res: Response) => {
  const { sheetId, recordId } = req.params;

  const result = await pgPool.query(
    `SELECT * FROM docs
     WHERE table_id = $1 AND record_id = $2 AND deleted_at IS NULL
     ORDER BY updated_at DESC`,
    [sheetId, recordId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'No document bound to this record' });
  }

  return res.json(result.rows);
});

// ---- AUTO-GENERATE doc from blueprint ----
router.post('/auto-generate', async (req: Request, res: Response) => {
  const { workspaceId, blueprintId, sheetId, recordId, variables = {} } = req.body as AutoGenerateBody;

  if (!workspaceId || !blueprintId || !sheetId || !recordId) {
    return res.status(400).json({ error: 'workspaceId, blueprintId, sheetId, and recordId are required' });
  }

  // Check if a doc is already bound
  const existing = await pgPool.query(
    'SELECT id FROM docs WHERE table_id = $1 AND record_id = $2 AND deleted_at IS NULL LIMIT 1',
    [sheetId, recordId],
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({
      error: 'A document is already bound to this record',
      docId: existing.rows[0].id,
    });
  }

  // Fetch blueprint
  const blueprintResult = await pgPool.query(
    'SELECT * FROM wiki_templates WHERE id = $1',
    [blueprintId],
  );
  if (blueprintResult.rows.length === 0) {
    return res.status(404).json({ error: 'Blueprint not found' });
  }
  const blueprint = blueprintResult.rows[0];

  // Substitute variables in blueprint content
  let contentStr = JSON.stringify(blueprint.content);
  for (const [key, value] of Object.entries(variables)) {
    contentStr = contentStr.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }
  const content = JSON.parse(contentStr);

  // Build title from blueprint name + variables
  let title = blueprint.name;
  if (variables['title']) {
    title = variables['title'];
  } else if (variables['name']) {
    title = variables['name'];
  }

  const slug = title.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const plainText = scanText(content);
  const docId = nanoid();

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO docs (id, space_id, title, slug, content, plain_text, table_id, record_id, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
      [docId, workspaceId, title, slug, JSON.stringify(content), plainText, sheetId, recordId, req.user.id],
    );

    await client.query(
      `INSERT INTO revisions (document_id, version, title, content, plain_text, edited_by)
       VALUES ($1, 1, $2, $3, $4, $5)`,
      [docId, title, JSON.stringify(content), plainText, req.user.id],
    );

    await client.query('COMMIT');

    const doc = await pgPool.query('SELECT * FROM docs WHERE id = $1', [docId]);
    return res.status(201).json(doc.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;
