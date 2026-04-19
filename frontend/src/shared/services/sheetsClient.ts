/**
 * sheetsClient.ts — HTTP client for MWS Tables API (proxied via backend).
 * All requests go through /api/v1/sheets/* → backend → tables.mws.ru
 */

const ENDPOINT = '/api/v1/sheets';

async function request<T = any>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(`${ENDPOINT}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!resp.ok) {
    throw new Error(`Sheets ${resp.status}: ${await resp.text().catch(() => '')}`);
  }
  return resp.json();
}

/* ====== Domain types ====== */

export interface Workspace {
  id: string;
  name: string;
}

export interface SheetNode {
  id: string;
  name: string;
  type: string;
  icon: string;
  children?: SheetNode[];
}

export interface SheetColumn {
  id: string;
  name: string;
  type: string;
  isPrimary?: boolean;
}

export interface Perspective {
  id: string;
  name: string;
  type: string;
}

export interface SheetRow {
  rowId: string;
  fields: Record<string, any>;
}

/* ====== Queries ====== */

export async function verifyConnection(): Promise<{ ok: boolean; workspaces?: Workspace[]; error?: string }> {
  return request('/check');
}

export async function getDefaultWorkspaceId(): Promise<string> {
  const data = await request<{ workspaceId?: string; spaceId?: string }>('/default-workspace');
  return data.workspaceId || data.spaceId || '';
}

export async function fetchWorkspaces(): Promise<{ spaces: Workspace[] }> {
  return request('/workspaces');
}

export async function fetchNodes(workspaceId: string): Promise<{ nodes: SheetNode[] }> {
  return request(`/workspaces/${workspaceId}/nodes`);
}

export async function searchEntries(workspaceId: string, keyword: string): Promise<{ nodes: SheetNode[] }> {
  return request(`/workspaces/${workspaceId}/nodes/search?keyword=${encodeURIComponent(keyword)}`);
}

export async function fetchColumns(sheetId: string): Promise<{ fields: SheetColumn[] }> {
  return request(`/datasheets/${sheetId}/fields`);
}

export async function fetchPerspectives(sheetId: string): Promise<{ views: Perspective[] }> {
  return request(`/datasheets/${sheetId}/views`);
}

export async function fetchRows(
  sheetId: string,
  opts: { perspectiveId?: string; page?: number; size?: number } = {},
): Promise<{ records: SheetRow[]; total: number }> {
  const params = new URLSearchParams();
  if (opts.perspectiveId) params.set('viewId', opts.perspectiveId);
  if (opts.page) params.set('pageNum', String(opts.page));
  if (opts.size) params.set('pageSize', String(opts.size));
  params.set('cellFormat', 'json');
  return request(`/datasheets/${sheetId}/records?${params}`);
}

export async function insertRows(
  sheetId: string,
  rows: Array<{ fields: Record<string, any> }>,
): Promise<{ records: SheetRow[] }> {
  return request(`/datasheets/${sheetId}/records`, {
    method: 'POST',
    body: JSON.stringify({ records: rows }),
  });
}

export async function patchRows(
  sheetId: string,
  rows: Array<{ recordId: string; fields: Record<string, any> }>,
): Promise<{ records: SheetRow[] }> {
  return request(`/datasheets/${sheetId}/records`, {
    method: 'PATCH',
    body: JSON.stringify({ records: rows }),
  });
}

export async function removeRows(sheetId: string, rowIds: string[]): Promise<void> {
  const qs = rowIds.map((id) => `recordIds=${id}`).join('&');
  await request(`/datasheets/${sheetId}/records?${qs}`, { method: 'DELETE' });
}

/* ====== Utilities ====== */

export function flattenSheets(nodes: SheetNode[]): SheetNode[] {
  const out: SheetNode[] = [];
  function traverse(list: SheetNode[]) {
    for (const n of list) {
      if (n.type === 'Datasheet') out.push(n);
      if (n.children) traverse(n.children);
    }
  }
  traverse(nodes);
  return out;
}

/* ====== Row Cache (memory + localStorage) ====== */

interface CacheSlot {
  columns: SheetColumn[];
  rows: SheetRow[];
  ts: number;
}

const MEM_TTL = 60_000;
const LS_KEY_PREFIX = 'df_sc_';
const memStore = new Map<string, CacheSlot>();

function lsKey(sheetId: string) {
  return `${LS_KEY_PREFIX}${sheetId}`;
}

export const sheetCache = {
  get(sheetId: string): { columns: SheetColumn[]; rows: SheetRow[] } | null {
    const slot = memStore.get(sheetId);
    if (slot && Date.now() - slot.ts < MEM_TTL) {
      return { columns: slot.columns, rows: slot.rows };
    }
    try {
      const raw = localStorage.getItem(lsKey(sheetId));
      if (raw) {
        const parsed: CacheSlot = JSON.parse(raw);
        if (Date.now() - parsed.ts < MEM_TTL * 5) {
          memStore.set(sheetId, parsed);
          return { columns: parsed.columns, rows: parsed.rows };
        }
        localStorage.removeItem(lsKey(sheetId));
      }
    } catch { /* noop */ }
    return null;
  },

  set(sheetId: string, columns: SheetColumn[], rows: SheetRow[]) {
    const slot: CacheSlot = { columns, rows, ts: Date.now() };
    memStore.set(sheetId, slot);
    try {
      localStorage.setItem(lsKey(sheetId), JSON.stringify(slot));
    } catch { /* quota overflow */ }
  },

  flush() {
    memStore.clear();
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(LS_KEY_PREFIX))
        .forEach((k) => localStorage.removeItem(k));
    } catch { /* noop */ }
  },
};
