/**
 * sheetsGateway.ts — HTTP gateway for MWS Tables REST API (APITable-compatible).
 *
 * Origin: https://tables.mws.ru/fusion/v1
 * Auth: Bearer token (API Token from MWS Tables settings)
 *
 * Endpoints covered:
 *   - GET  /spaces                         — fetch workspaces
 *   - GET  /spaces/:spaceId/nodes          — fetch nodes (tables, folders, pages)
 *   - GET  /datasheets/:datasheetId/fields  — fetch columns
 *   - GET  /datasheets/:datasheetId/views   — fetch perspectives
 *   - GET  /datasheets/:datasheetId/records — fetch rows with optional viewId, sort, filter
 *   - POST /datasheets/:datasheetId/records — insert rows
 *   - PATCH /datasheets/:datasheetId/records — patch rows
 *   - DELETE /datasheets/:datasheetId/records — remove rows
 */

const ORIGIN = process.env.MWS_TABLES_BASE_URL || 'https://tables.mws.ru';
const ENDPOINT = `${ORIGIN}/fusion/v1`;
const AUTH_TOKEN = process.env.MWS_TABLES_API_TOKEN || '';

function authHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${AUTH_TOKEN}`,
    'Content-Type': 'application/json',
  };
}

async function request<T = any>(route: string, opts?: RequestInit): Promise<T> {
  const endpoint = `${ENDPOINT}${route}`;
  const resp = await fetch(endpoint, {
    ...opts,
    headers: { ...authHeaders(), ...opts?.headers },
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`MWS Tables API ${resp.status}: ${body.slice(0, 500)}`);
  }

  const payload = await resp.json();
  // APITable wraps responses in { success, code, message, data }
  if (payload.success === false) {
    throw new Error(`MWS Tables API error: ${payload.message || JSON.stringify(payload)}`);
  }
  return payload.data ?? payload;
}

/* ====== Workspaces ====== */

export interface Workspace {
  id: string;
  name: string;
  isAdmin: boolean;
}

export async function fetchWorkspaces(): Promise<{ spaces: Workspace[] }> {
  return request('/spaces');
}

/* ====== Nodes (tables, folders, forms, dashboards) ====== */

export interface SheetNode {
  id: string;
  name: string;
  type: 'Datasheet' | 'Folder' | 'Form' | 'Dashboard' | 'Mirror';
  icon: string;
  isFav: boolean;
  children?: SheetNode[];
}

export async function fetchNodes(spaceId: string): Promise<{ nodes: SheetNode[] }> {
  return request(`/spaces/${spaceId}/nodes`);
}

export async function searchEntries(spaceId: string, keyword: string): Promise<{ nodes: SheetNode[] }> {
  const encoded = encodeURIComponent(keyword);
  return request(`/spaces/${spaceId}/nodes?type=Datasheet&keyword=${encoded}`);
}

/* ====== Columns (fields) ====== */

export interface Column {
  id: string;
  name: string;
  type: string;
  property?: Record<string, any>;
  editable: boolean;
  isPrimary?: boolean;
}

export async function fetchColumns(datasheetId: string): Promise<{ fields: Column[] }> {
  return request(`/datasheets/${datasheetId}/fields`);
}

export async function addColumn(
  datasheetId: string,
  col: { name: string; type: string; property?: Record<string, any> },
): Promise<Column> {
  return request(`/datasheets/${datasheetId}/fields`, {
    method: 'POST',
    body: JSON.stringify(col),
  });
}

export async function dropColumn(datasheetId: string, columnId: string): Promise<void> {
  await request(`/datasheets/${datasheetId}/fields/${columnId}`, {
    method: 'DELETE',
  });
}

/* ====== Perspectives (views) ====== */

export interface Perspective {
  id: string;
  name: string;
  type: string;
}

export async function fetchPerspectives(datasheetId: string): Promise<{ views: Perspective[] }> {
  return request(`/datasheets/${datasheetId}/views`);
}

/* ====== Rows (records) ====== */

export interface Row {
  recordId: string;
  fields: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

export interface FetchRowsParams {
  viewId?: string;
  pageNum?: number;
  pageSize?: number;
  sort?: Array<{ field: string; order: 'asc' | 'desc' }>;
  recordIds?: string[];
  fieldNames?: string[];
  filterByFormula?: string;
  cellFormat?: 'json' | 'string';
}

export async function fetchRows(
  datasheetId: string,
  params: FetchRowsParams = {},
): Promise<{ records: Row[]; total: number; pageNum: number; pageSize: number }> {
  const qs = new URLSearchParams();
  if (params.viewId) qs.set('viewId', params.viewId);
  if (params.pageNum) qs.set('pageNum', String(params.pageNum));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params.cellFormat) qs.set('cellFormat', params.cellFormat);
  if (params.fieldNames) {
    params.fieldNames.forEach((name) => qs.append('fieldNames', name));
  }
  if (params.recordIds) {
    params.recordIds.forEach((rid) => qs.append('recordIds', rid));
  }
  if (params.sort) {
    qs.set('sort', JSON.stringify(params.sort));
  }
  if (params.filterByFormula) {
    qs.set('filterByFormula', params.filterByFormula);
  }

  const queryStr = qs.toString();
  return request(`/datasheets/${datasheetId}/records${queryStr ? `?${queryStr}` : ''}`);
}

export async function insertRows(
  datasheetId: string,
  rows: Array<{ fields: Record<string, any> }>,
): Promise<{ records: Row[] }> {
  return request(`/datasheets/${datasheetId}/records`, {
    method: 'POST',
    body: JSON.stringify({ records: rows }),
  });
}

export async function patchRows(
  datasheetId: string,
  rows: Array<{ recordId: string; fields: Record<string, any> }>,
): Promise<{ records: Row[] }> {
  return request(`/datasheets/${datasheetId}/records`, {
    method: 'PATCH',
    body: JSON.stringify({ records: rows }),
  });
}

export async function removeRows(datasheetId: string, rowIds: string[]): Promise<void> {
  const qs = rowIds.map((rid) => `recordIds=${rid}`).join('&');
  await request(`/datasheets/${datasheetId}/records?${qs}`, {
    method: 'DELETE',
  });
}

/* ====== Datasheets ====== */

export async function provisionSheet(
  spaceId: string,
  spec: { name: string; folderId?: string; description?: string; fields?: Array<{ name: string; type: string }> },
): Promise<{ id: string; createdAt: string }> {
  return request(`/spaces/${spaceId}/datasheets`, {
    method: 'POST',
    body: JSON.stringify(spec),
  });
}

/* ====== Attachments ====== */

export async function uploadAsset(datasheetId: string, blob: Uint8Array, filename: string): Promise<any> {
  const form = new FormData();
  form.append('file', new Blob([blob as any]), filename);

  const uploadUrl = `${ENDPOINT}/datasheets/${datasheetId}/attachments`;
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
    body: form,
  });

  if (!resp.ok) {
    throw new Error(`Upload failed: ${resp.status}`);
  }
  const payload = await resp.json();
  return payload.data;
}

/* ====== Embedded Links ====== */

export async function fetchEmbeddedLinks(nodeId: string): Promise<any[]> {
  return request(`/nodes/${nodeId}/embeddedLinks`);
}

export async function createEmbeddedLink(nodeId: string, body?: Record<string, any>): Promise<any> {
  return request(`/nodes/${nodeId}/embeddedLinks`, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  });
}

/* ====== Health / connectivity check ====== */

export async function verifyConnection(): Promise<{ ok: boolean; spaces?: Workspace[]; error?: string }> {
  try {
    const data = await fetchWorkspaces();
    return { ok: true, spaces: data.spaces };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
