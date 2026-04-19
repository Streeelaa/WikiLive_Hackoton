import { atom } from 'jotai';
import type { Doc, SearchHit } from '../types/models';

const API = '/api/v1/docs';

/* ── primitive atoms ── */

export const docCacheAtom = atom<Map<string, Doc>>(new Map());
export const activeDocIdAtom = atom<string | null>(null);
export const editorRefAtom = atom<any>(null);
export const loadingAtom = atom(false);
export const savingAtom = atom(false);
export const searchHitsAtom = atom<SearchHit[]>([]);
export const searchingAtom = atom(false);
export const errorAtom = atom<string | null>(null);

/* ── derived / write atoms ── */

export const setActiveDocIdAtom = atom(null, (_get, set, id: string | null) => {
  set(activeDocIdAtom, id);
});

export const setEditorRefAtom = atom(null, (_get, set, editor: any) => {
  set(editorRefAtom, editor);
});

export const clearErrorAtom = atom(null, (_get, set) => {
  set(errorAtom, null);
});

export const loadDocAtom = atom(null, async (get, set, id: string) => {
  const cache = get(docCacheAtom);
  const cached = cache.get(id);
  if (cached) {
    set(activeDocIdAtom, id);
    return cached;
  }

  set(loadingAtom, true);
  set(errorAtom, null);
  try {
    const res = await fetch(`${API}/${id}`);
    if (!res.ok) throw new Error(`Load failed: ${res.statusText}`);
    const doc: Doc = await res.json();
    const next = new Map(get(docCacheAtom));
    next.set(doc.id, doc);
    set(docCacheAtom, next);
    set(activeDocIdAtom, doc.id);
    set(loadingAtom, false);
    return doc;
  } catch (err) {
    set(loadingAtom, false);
    set(errorAtom, err instanceof Error ? err.message : 'Load failed');
    return null;
  }
});

export const createDocAtom = atom(null, async (get, set, partial: Partial<Doc>) => {
  set(savingAtom, true);
  set(errorAtom, null);
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    if (!res.ok) throw new Error(`Create failed: ${res.statusText}`);
    const doc: Doc = await res.json();
    const next = new Map(get(docCacheAtom));
    next.set(doc.id, doc);
    set(docCacheAtom, next);
    set(activeDocIdAtom, doc.id);
    set(savingAtom, false);
    return doc;
  } catch (err) {
    set(savingAtom, false);
    set(errorAtom, err instanceof Error ? err.message : 'Create failed');
    return null;
  }
});

export const updateDocAtom = atom(null, async (get, set, id: string, updates: Partial<Doc>) => {
  set(savingAtom, true);
  set(errorAtom, null);
  try {
    const res = await fetch(`${API}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error(`Update failed: ${res.statusText}`);
    const doc: Doc = await res.json();
    const next = new Map(get(docCacheAtom));
    next.set(doc.id, doc);
    set(docCacheAtom, next);
    set(savingAtom, false);
    return doc;
  } catch (err) {
    set(savingAtom, false);
    set(errorAtom, err instanceof Error ? err.message : 'Update failed');
    return null;
  }
});

export const deleteDocAtom = atom(null, async (get, set, id: string) => {
  set(loadingAtom, true);
  set(errorAtom, null);
  try {
    const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`Delete failed: ${res.statusText}`);
    const next = new Map(get(docCacheAtom));
    next.delete(id);
    const current = get(activeDocIdAtom);
    set(docCacheAtom, next);
    if (current === id) set(activeDocIdAtom, null);
    set(loadingAtom, false);
    return true;
  } catch (err) {
    set(loadingAtom, false);
    set(errorAtom, err instanceof Error ? err.message : 'Delete failed');
    return false;
  }
});

export const queryDocsAtom = atom(null, async (get, set, query: string) => {
  if (!query.trim()) {
    set(searchHitsAtom, []);
    set(searchingAtom, false);
    return [];
  }
  set(searchingAtom, true);
  try {
    const res = await fetch(`/api/v1/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error(`Search failed: ${res.statusText}`);
    const hits: SearchHit[] = await res.json();
    set(searchHitsAtom, hits);
    set(searchingAtom, false);
    return hits;
  } catch (err) {
    set(searchingAtom, false);
    set(errorAtom, err instanceof Error ? err.message : 'Search failed');
    return [];
  }
});

export const setDocLocalAtom = atom(null, (get, set, doc: Doc) => {
  const next = new Map(get(docCacheAtom));
  next.set(doc.id, doc);
  set(docCacheAtom, next);
});
