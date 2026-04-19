/**
 * sheets.ctrl.ts — Proxy controller for MWS Tables API (Express 5).
 *
 * Mount prefix: /api/v1/sheets
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import * as mws from '../providers/sheetsGateway.js';

const router = Router();

// ---- Connection check ----
router.get('/check', async (_req: Request, res: Response) => {
  const status = await mws.verifyConnection();
  return res.json(status);
});

// ---- Default workspace ID (from .env) ----
router.get('/default-workspace', async (_req: Request, res: Response) => {
  const workspaceId = process.env.MWS_TABLES_SPACE_ID || '';
  return res.json({ workspaceId });
});

// ---- Workspaces ----
router.get('/workspaces', async (_req: Request, res: Response) => {
  const data = await mws.fetchWorkspaces();
  return res.json(data);
});

// ---- Nodes (tables, folders, etc.) ----
router.get('/workspaces/:workspaceId/nodes', async (req: Request, res: Response) => {
  const workspaceId = String(req.params.workspaceId);
  const data = await mws.fetchNodes(workspaceId);
  return res.json(data);
});

router.get('/workspaces/:workspaceId/nodes/search', async (req: Request, res: Response) => {
  const workspaceId = String(req.params.workspaceId);
  const keyword = String(req.query.keyword || '');
  const data = await mws.searchEntries(workspaceId, keyword);
  return res.json(data);
});

// ---- Fields (columns) ----
router.get('/datasheets/:datasheetId/fields', async (req: Request, res: Response) => {
  const datasheetId = String(req.params.datasheetId);
  const data = await mws.fetchColumns(datasheetId);
  return res.json(data);
});

// ---- Views ----
router.get('/datasheets/:datasheetId/views', async (req: Request, res: Response) => {
  const datasheetId = String(req.params.datasheetId);
  const data = await mws.fetchPerspectives(datasheetId);
  return res.json(data);
});

// ---- Records (GET) ----
router.get('/datasheets/:datasheetId/records', async (req: Request, res: Response) => {
  const datasheetId = String(req.params.datasheetId);
  const qs = req.query as Record<string, string>;

  const data = await mws.fetchRows(datasheetId, {
    viewId: qs.viewId,
    pageNum: qs.pageNum ? Number(qs.pageNum) : undefined,
    pageSize: qs.pageSize ? Number(qs.pageSize) : undefined,
    cellFormat: (qs.cellFormat as 'json' | 'string') || 'json',
  });
  return res.json(data);
});

// ---- Records (CREATE) ----
router.post('/datasheets/:datasheetId/records', async (req: Request, res: Response) => {
  const datasheetId = String(req.params.datasheetId);
  const { records } = req.body as { records: Array<{ fields: Record<string, any> }> };
  const data = await mws.insertRows(datasheetId, records);
  return res.json(data);
});

// ---- Records (UPDATE) ----
router.patch('/datasheets/:datasheetId/records', async (req: Request, res: Response) => {
  const datasheetId = String(req.params.datasheetId);
  const { records } = req.body as { records: Array<{ recordId: string; fields: Record<string, any> }> };
  const data = await mws.patchRows(datasheetId, records);
  return res.json(data);
});

// ---- Records (DELETE) ----
router.delete('/datasheets/:datasheetId/records', async (req: Request, res: Response) => {
  const datasheetId = String(req.params.datasheetId);
  const { recordIds } = req.query as { recordIds: string | string[] };
  const ids = Array.isArray(recordIds) ? recordIds : [recordIds];
  await mws.removeRows(datasheetId, ids);
  return res.json({ success: true });
});

// ---- Create datasheet ----
router.post('/workspaces/:workspaceId/datasheets', async (req: Request, res: Response) => {
  const workspaceId = String(req.params.workspaceId);
  const body = req.body as { name: string; folderId?: string; description?: string; fields?: any[] };
  const data = await mws.provisionSheet(workspaceId, body);
  return res.json(data);
});

// ---- Embedded links ----
router.get('/nodes/:nodeId/embeddedLinks', async (req: Request, res: Response) => {
  const nodeId = String(req.params.nodeId);
  const data = await mws.fetchEmbeddedLinks(nodeId);
  return res.json(data);
});

router.post('/nodes/:nodeId/embeddedLinks', async (req: Request, res: Response) => {
  const nodeId = String(req.params.nodeId);
  const data = await mws.createEmbeddedLink(nodeId, req.body as Record<string, any>);
  return res.json(data);
});

export default router;
