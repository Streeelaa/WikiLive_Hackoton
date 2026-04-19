/**
 * expressions.ctrl.ts — Expression evaluation controller (Express 5).
 *
 * Mount prefix: /api/v1/expressions
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { pgPool } from '../database.js';
import { resolve, type ExpressionContext } from '../providers/expressionEngine.js';

interface EvalBody {
  expression: string;
  context?: {
    sheetId?: string;
    recordId?: string;
  };
}

const router = Router();

// ---- EVAL an expression ----
router.post('/eval', async (req: Request, res: Response) => {
  const { expression, context: bodyCtx } = req.body as EvalBody;

  if (!expression) {
    return res.status(400).json({ error: 'expression is required' });
  }

  // Build formula context with database-backed resolvers
  const formulaContext: ExpressionContext = {
    getCellValue: async (sheetId: string, recordId: string, fieldId: string) => {
      // In a real implementation this would query the MWS Tables API.
      // For hackathon: try to read from a cached/mock source.
      try {
        const result = await pgPool.query(
          `SELECT result FROM wiki_formula_cache
           WHERE expression = $1 AND (expires_at IS NULL OR expires_at > now())
           LIMIT 1`,
          [`cell:${sheetId}.${recordId}.${fieldId}`],
        );
        if (result.rows.length > 0) {
          return result.rows[0].result;
        }
      } catch {
        // table might not exist yet
      }
      return null;
    },

    getLinkedCount: async (docId: string) => {
      const result = await pgPool.query(
        'SELECT COUNT(*) AS cnt FROM cross_refs WHERE target_id = $1',
        [docId],
      );
      return Number(result.rows[0].cnt);
    },

    getRollup: async (_sheetId: string, _fieldId: string, _fn: string) => {
      // Placeholder: in production, query the tables service
      // For now return 0
      return 0;
    },
  };

  try {
    const result = await resolve(expression, formulaContext);

    // Cache the result
    try {
      await pgPool.query(
        `INSERT INTO wiki_formula_cache (document_id, expression, result, computed_at, expires_at)
         VALUES ($1, $2, $3, now(), now() + interval '5 minutes')
         ON CONFLICT DO NOTHING`,
        [
          bodyCtx?.recordId ?? '00000000-0000-0000-0000-000000000000',
          expression,
          JSON.stringify(result),
        ],
      );
    } catch {
      // Cache write failure is non-critical
    }

    return res.json({ expression, result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ---- GET live cell value ----
router.get('/cell-ref/:sheetId/:recordId/:fieldId', async (req: Request, res: Response) => {
  const { sheetId, recordId, fieldId } = req.params;

  // In production this would proxy to the MWS Tables data API.
  // For hackathon: check formula cache or return a placeholder.
  const cacheKey = `cell:${sheetId}.${recordId}.${fieldId}`;

  try {
    const result = await pgPool.query(
      `SELECT result, computed_at FROM wiki_formula_cache
       WHERE expression = $1 AND (expires_at IS NULL OR expires_at > now())
       ORDER BY computed_at DESC
       LIMIT 1`,
      [cacheKey],
    );

    if (result.rows.length > 0) {
      return res.json({
        sheetId,
        recordId,
        fieldId,
        value: result.rows[0].result,
        computedAt: result.rows[0].computed_at,
        cached: true,
      });
    }

    return res.json({
      sheetId,
      recordId,
      fieldId,
      value: null,
      cached: false,
      message: 'No cached value. Connect the Tables data source for live values.',
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch cell value' });
  }
});

export default router;
