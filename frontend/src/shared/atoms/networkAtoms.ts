import { atom } from 'jotai';
import type { NetworkNode, NetworkEdge } from '../types/models';

const API = '/api/v1';

/* ── primitive atoms ── */
export const networkNodesAtom = atom<NetworkNode[]>([]);
export const networkEdgesAtom = atom<NetworkEdge[]>([]);
export const selectedNetworkNodeAtom = atom<string | null>(null);
export const networkLoadingAtom = atom(false);
export const networkErrorAtom = atom<string | null>(null);

/* ── write atoms ── */
export const loadNetworkAtom = atom(null, async (_get, set) => {
  set(networkLoadingAtom, true);
  set(networkErrorAtom, null);
  try {
    const res = await fetch(`${API}/network`);
    if (!res.ok) throw new Error(`Network fetch failed: ${res.statusText}`);
    const data: { nodes: NetworkNode[]; edges: NetworkEdge[] } = await res.json();
    set(networkNodesAtom, data.nodes);
    set(networkEdgesAtom, data.edges);
    set(networkLoadingAtom, false);
  } catch (err) {
    set(networkLoadingAtom, false);
    set(networkErrorAtom, err instanceof Error ? err.message : 'Network fetch failed');
  }
});

export const loadNeighborsAtom = atom(null, async (_get, set, nodeId: string, depth = 2) => {
  set(networkLoadingAtom, true);
  set(networkErrorAtom, null);
  try {
    const res = await fetch(`${API}/network/neighborhood/${nodeId}?depth=${depth}`);
    if (!res.ok) throw new Error(`Neighbor fetch failed: ${res.statusText}`);
    const data: { nodes: NetworkNode[]; edges: NetworkEdge[] } = await res.json();
    set(networkNodesAtom, data.nodes);
    set(networkEdgesAtom, data.edges);
    set(networkLoadingAtom, false);
  } catch (err) {
    set(networkLoadingAtom, false);
    set(networkErrorAtom, err instanceof Error ? err.message : 'Neighbor fetch failed');
  }
});

export const pickNetworkNodeAtom = atom(null, (_get, set, nodeId: string | null) => {
  set(selectedNetworkNodeAtom, nodeId);
});

export const setNetworkDataAtom = atom(null, (_get, set, nodes: NetworkNode[], edges: NetworkEdge[]) => {
  set(networkNodesAtom, nodes);
  set(networkEdgesAtom, edges);
});

export const clearNetworkErrorAtom = atom(null, (_get, set) => {
  set(networkErrorAtom, null);
});
