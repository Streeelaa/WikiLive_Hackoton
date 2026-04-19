/**
 * documents.ctrl.ts — Document CRUD controller (Express 5).
 *
 * Mount prefix: /api/v1/docs
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { nanoid } from 'nanoid';
import { pgPool } from '../database.js';
import { scanLinks, scanText } from '../providers/contentScanner.js';

interface CreateBody {
  workspaceId: string;
  title: string;
  slug?: string;
  content?: Record<string, unknown>;
  sheetId?: string;
  recordId?: string;
  parentId?: string | null;
}

interface UpdateBody {
  title?: string;
  slug?: string;
  content?: Record<string, unknown>;
  parentId?: string | null;
}

interface ListQuery {
  workspaceId?: string;
  search?: string;
  page?: string;
  limit?: string;
}

const router = Router();
const DOC_SELECT = `
  SELECT
    id,
    space_id AS "workspaceId",
    title,
    slug,
    content,
    parent_id AS "parentId",
    created_by AS "createdBy",
    updated_by AS "updatedBy",
    created_at AS "createdAt",
    updated_at AS "updatedAt"
  FROM docs
`;

interface TreeRow {
  id: string;
  title: string;
  slug: string;
  parentId: string | null;
  workspaceId: string;
}

function buildDocTree(rows: TreeRow[]) {
  const nodeMap = new Map(
    rows.map((row) => [
      row.id,
      {
        ...row,
        hasChildren: false,
        children: [] as Array<TreeRow & { hasChildren: boolean; children: any[] }>,
      },
    ]),
  );

  const roots: Array<TreeRow & { hasChildren: boolean; children: any[] }> = [];

  rows.forEach((row) => {
    const node = nodeMap.get(row.id);
    if (!node) return;

    if (row.parentId && nodeMap.has(row.parentId)) {
      const parent = nodeMap.get(row.parentId);
      if (parent) {
        parent.children.push(node);
        parent.hasChildren = true;
        return;
      }
    }

    roots.push(node);
  });

  const sortNodes = (nodes: Array<TreeRow & { hasChildren: boolean; children: any[] }>) => {
    nodes.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    nodes.forEach((node) => sortNodes(node.children));
  };

  sortNodes(roots);
  return roots;
}

// ---- TREE ----
router.get('/tree', async (_req: Request, res: Response) => {
  const result = await pgPool.query<TreeRow>(
    `SELECT
       id,
       title,
       slug,
       parent_id AS "parentId",
       space_id AS "workspaceId"
     FROM docs
     WHERE deleted_at IS NULL
     ORDER BY title ASC`,
  );

  return res.json(buildDocTree(result.rows));
});

// ---- CREATE ----
router.post('/', async (req: Request, res: Response) => {
  const body = req.body as CreateBody;
  const { workspaceId, title, content, sheetId, recordId, parentId = null } = body;

  if (!workspaceId || !title) {
    return res.status(400).json({ error: 'workspaceId and title are required' });
  }

  const slug =
    body.slug ?? title.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const plainText = content ? scanText(content as any) : '';
  const docId = nanoid();

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO docs (id, space_id, title, slug, content, plain_text, table_id, record_id, parent_id, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)`,
      [docId, workspaceId, title, slug, JSON.stringify(content ?? {}), plainText, sheetId ?? null, recordId ?? null, parentId, req.user.id],
    );

    // Insert initial revision
    await client.query(
      `INSERT INTO revisions (document_id, version, title, content, plain_text, edited_by)
       VALUES ($1, 1, $2, $3, $4, $5)`,
      [docId, title, JSON.stringify(content ?? {}), plainText, req.user.id],
    );

    // Extract and persist cross-references
    if (content) {
      const links = scanLinks(content as any);
      for (const link of links) {
        const targetRow = await client.query(
          `SELECT id FROM docs WHERE (slug = $1 OR id::text = $1) AND space_id = $2 AND deleted_at IS NULL LIMIT 1`,
          [link.target, workspaceId],
        );
        if (targetRow.rows.length > 0) {
          await client.query(
            `INSERT INTO cross_refs (source_id, target_id, context) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [docId, targetRow.rows[0].id, link.context],
          );
        }
      }
    }

    await client.query('COMMIT');

    const doc = await pgPool.query(`${DOC_SELECT} WHERE id = $1`, [docId]);
    return res.status(201).json(doc.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// ---- GET by ID or slug ----
router.get('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await pgPool.query(
    `${DOC_SELECT} WHERE deleted_at IS NULL AND (id::text = $1 OR slug = $1) LIMIT 1`,
    [id],
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Document not found' });
  }
  return res.json(result.rows[0]);
});

// ---- LIST (with search, workspace filter, pagination) ----
router.get('/', async (req: Request, res: Response) => {
  const { workspaceId, search, page = '1', limit = '50' } = req.query as ListQuery;
  const pageNum = Math.max(1, Number(page));
  const pageSize = Math.min(100, Math.max(1, Number(limit)));
  const offset = (pageNum - 1) * pageSize;

  const conditions: string[] = ['deleted_at IS NULL'];
  const params: unknown[] = [];
  let paramIdx = 0;

  if (workspaceId) {
    paramIdx++;
    conditions.push(`space_id = $${paramIdx}`);
    params.push(workspaceId);
  }

  if (search) {
    paramIdx++;
    conditions.push(`search_vector @@ plainto_tsquery('russian', $${paramIdx})`);
    params.push(search);
  }

  const where = conditions.join(' AND ');

  const countResult = await pgPool.query(
    `SELECT COUNT(*) AS total FROM docs WHERE ${where}`,
    params,
  );

  paramIdx++;
  params.push(pageSize);
  const limitParam = paramIdx;
  paramIdx++;
  params.push(offset);
  const offsetParam = paramIdx;

  const docsResult = await pgPool.query(
    `SELECT
       id,
       space_id AS "workspaceId",
       title,
       slug,
       parent_id AS "parentId",
       table_id AS "tableId",
       record_id AS "recordId",
       created_at AS "createdAt",
       updated_at AS "updatedAt"
     FROM docs
     WHERE ${where}
     ORDER BY updated_at DESC
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  );

  return res.json({
    data: docsResult.rows,
    pagination: {
      page: pageNum,
      limit: pageSize,
      total: Number(countResult.rows[0].total),
    },
  });
});

// ---- UPDATE ----
router.patch('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const body = req.body as UpdateBody;

  // Fetch current doc
  const current = await pgPool.query(
    'SELECT * FROM docs WHERE id = $1 AND deleted_at IS NULL',
    [id],
  );
  if (current.rows.length === 0) {
    return res.status(404).json({ error: 'Document not found' });
  }
  const doc = current.rows[0];

  const newTitle = body.title ?? doc.title;
  const newSlug = body.slug ?? doc.slug;
  const newContent = body.content ?? doc.content;
  const newPlainText = body.content ? scanText(body.content as any) : doc.plain_text;
  const newParentId = body.parentId === undefined ? doc.parent_id : body.parentId;

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE docs
       SET title = $1, slug = $2, content = $3, plain_text = $4, parent_id = $5, updated_by = $6
       WHERE id = $7`,
      [newTitle, newSlug, JSON.stringify(newContent), newPlainText, newParentId, req.user.id, id],
    );

    // Create new revision
    const revResult = await client.query(
      'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM revisions WHERE document_id = $1',
      [id],
    );
    const nextVersion = revResult.rows[0].next_version;

    await client.query(
      `INSERT INTO revisions (document_id, version, title, content, plain_text, edited_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, nextVersion, newTitle, JSON.stringify(newContent), newPlainText, req.user.id],
    );

    // Re-extract cross-references
    if (body.content) {
      await client.query('DELETE FROM cross_refs WHERE source_id = $1', [id]);
      const links = scanLinks(body.content as any);
      for (const link of links) {
        const targetRow = await client.query(
          `SELECT id FROM docs WHERE (slug = $1 OR id::text = $1) AND space_id = $2 AND deleted_at IS NULL LIMIT 1`,
          [link.target, doc.space_id],
        );
        if (targetRow.rows.length > 0) {
          await client.query(
            `INSERT INTO cross_refs (source_id, target_id, context) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [id, targetRow.rows[0].id, link.context],
          );
        }
      }
    }

    await client.query('COMMIT');

    const updated = await pgPool.query(`${DOC_SELECT} WHERE id = $1`, [id]);
    return res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// ---- SOFT DELETE ----
router.delete('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await pgPool.query(
    'UPDATE docs SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id',
    [id],
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Document not found' });
  }
  return res.json({ deleted: true, id });
});

// ---- VERSION HISTORY ----
router.get('/:id/history', async (req: Request, res: Response) => {
  const { id } = req.params;

  const doc = await pgPool.query(
    'SELECT id FROM docs WHERE id = $1 AND deleted_at IS NULL',
    [id],
  );
  if (doc.rows.length === 0) {
    return res.status(404).json({ error: 'Document not found' });
  }

  const versions = await pgPool.query(
    `SELECT id, version, title, edited_by, created_at
     FROM revisions
     WHERE document_id = $1
     ORDER BY version DESC`,
    [id],
  );

  return res.json({ docId: id, versions: versions.rows });
});

// ---- VERSION DETAIL (with content) ----
router.get('/:id/history/:versionId', async (req: Request, res: Response) => {
  const { id, versionId } = req.params;

  const result = await pgPool.query(
    `SELECT * FROM revisions WHERE id = $1 AND document_id = $2`,
    [versionId, id],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Version not found' });
  }

  return res.json(result.rows[0]);
});

// ---- RESTORE VERSION ----
router.post('/:id/restore/:versionId', async (req: Request, res: Response) => {
  const { id, versionId } = req.params;

  // Get the revision to restore
  const revisionResult = await pgPool.query(
    `SELECT title, content, plain_text FROM revisions WHERE id = $1 AND document_id = $2`,
    [versionId, id],
  );

  if (revisionResult.rows.length === 0) {
    return res.status(404).json({ error: 'Version not found' });
  }

  const revision = revisionResult.rows[0];

  // Get the next version number
  const maxVersion = await pgPool.query(
    `SELECT COALESCE(MAX(version), 0) AS max_v FROM revisions WHERE document_id = $1`,
    [id],
  );
  const nextVersion = maxVersion.rows[0].max_v + 1;

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    // Update the document
    await client.query(
      `UPDATE docs SET title = $1, content = $2, plain_text = $3, updated_at = now() WHERE id = $4`,
      [revision.title, revision.content, revision.plain_text, id],
    );

    // Create a new revision entry
    await client.query(
      `INSERT INTO revisions (document_id, version, title, content, plain_text, edited_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, nextVersion, revision.title, JSON.stringify(revision.content), revision.plain_text, req.user.id],
    );

    await client.query('COMMIT');

    const updated = await pgPool.query('SELECT * FROM docs WHERE id = $1', [id]);
    return res.json({ restored: true, document: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export default router;
