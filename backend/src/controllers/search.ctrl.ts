/**
 * search.ctrl.ts — Full-text search & autocomplete controller (Express 5).
 *
 * Mount prefix: /api/v1/search
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { pgPool } from '../database.js';

interface SearchBody {
  query: string;
  workspaceId?: string;
  page?: number;
  limit?: number;
}

interface SuggestQuery {
  q?: string;
  workspaceId?: string;
  limit?: string;
}

const router = Router();

// ---- FULL-TEXT SEARCH ----
router.post('/', async (req: Request, res: Response) => {
  const body = req.body as SearchBody;
  const { query: searchQuery, workspaceId, page = 1, limit = 20 } = body;

  if (!searchQuery || searchQuery.trim().length === 0) {
    return res.json({ data: [], pagination: { page, limit, total: 0 } });
  }

  const pageSize = Math.min(100, Math.max(1, limit));
  const offset = (Math.max(1, page) - 1) * pageSize;

  const conditions: string[] = ['deleted_at IS NULL'];
  const params: unknown[] = [];
  let paramIdx = 0;

  // Full-text search condition
  paramIdx++;
  conditions.push(`search_vector @@ plainto_tsquery('russian', $${paramIdx})`);
  params.push(searchQuery);

  if (workspaceId) {
    paramIdx++;
    conditions.push(`space_id = $${paramIdx}`);
    params.push(workspaceId);
  }

  const where = conditions.join(' AND ');

  // Count
  const countResult = await pgPool.query(
    `SELECT COUNT(*) AS total FROM docs WHERE ${where}`,
    params,
  );

  // Ranked results
  const rankParams = [...params];
  paramIdx++;
  rankParams.push(pageSize);
  const limitIdx = paramIdx;
  paramIdx++;
  rankParams.push(offset);
  const offsetIdx = paramIdx;

  const results = await pgPool.query(
    `SELECT id, space_id, title, slug,
            ts_rank(search_vector, plainto_tsquery('russian', $1)) AS rank,
            ts_headline('russian', plain_text, plainto_tsquery('russian', $1),
                        'StartSel=<mark>, StopSel=</mark>, MaxWords=40, MinWords=20') AS snippet,
            updated_at
     FROM docs
     WHERE ${where}
     ORDER BY rank DESC, updated_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    rankParams,
  );

  return res.json({
    data: results.rows,
    pagination: {
      page: Math.max(1, page),
      limit: pageSize,
      total: Number(countResult.rows[0].total),
    },
  });
});

// ---- AUTOCOMPLETE / SUGGEST for [[wiki links]] ----
router.get('/suggest', async (req: Request, res: Response) => {
  const { q, workspaceId, limit = '10' } = req.query as SuggestQuery;

  if (!q || q.trim().length === 0) {
    return res.json({ suggestions: [] });
  }

  const maxResults = Math.min(50, Math.max(1, Number(limit)));

  const conditions: string[] = ['deleted_at IS NULL'];
  const params: unknown[] = [];
  let paramIdx = 0;

  // Use trigram similarity for fuzzy matching on title
  paramIdx++;
  conditions.push(`(title ILIKE $${paramIdx} OR slug ILIKE $${paramIdx})`);
  params.push(`%${q}%`);

  if (workspaceId) {
    paramIdx++;
    conditions.push(`space_id = $${paramIdx}`);
    params.push(workspaceId);
  }

  const where = conditions.join(' AND ');

  paramIdx++;
  params.push(maxResults);
  const limitIdx = paramIdx;

  // Also order by trigram similarity to the query
  paramIdx++;
  params.push(q);
  const simIdx = paramIdx;

  const result = await pgPool.query(
    `SELECT id, title, slug, space_id,
            similarity(title, $${simIdx}) AS sim
     FROM docs
     WHERE ${where}
     ORDER BY sim DESC, updated_at DESC
     LIMIT $${limitIdx}`,
    params,
  );

  return res.json({
    suggestions: result.rows.map((r: any) => ({
      id: r.id,
      title: r.title,
      slug: r.slug,
      workspaceId: r.space_id,
    })),
  });
});

export default router;
