/**
 * Transform API network data into D3.js-compatible format.
 */
import type { NetworkNode, NetworkEdge, NetworkNodeKind, NetworkEdgeKind } from '../types/models';

/** Raw network data from API */
export interface ApiNetworkData {
  nodes: ApiNetworkNode[];
  edges: ApiNetworkEdge[];
}

export interface ApiNetworkNode {
  id: string;
  label: string;
  type: string;
  metadata?: Record<string, unknown>;
}

export interface ApiNetworkEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  weight?: number;
}

/** Validated node kind */
const VALID_NODE_KINDS: Set<string> = new Set([
  'doc',
  'sheet',
  'row',
  'tag',
]);

/** Validated edge kind */
const VALID_EDGE_KINDS: Set<string> = new Set([
  'internal-link',
  'sheet-ref',
  'tag',
  'embed',
]);

function normalizeNodeKind(type: string): NetworkNodeKind {
  if (VALID_NODE_KINDS.has(type)) return type as NetworkNodeKind;
  // Attempt fuzzy mapping
  const lower = type.toLowerCase();
  if (lower.includes('wiki') || lower.includes('page') || lower.includes('doc')) return 'doc';
  if (lower.includes('table') || lower.includes('sheet')) return 'sheet';
  if (lower.includes('record') || lower.includes('row')) return 'row';
  if (lower.includes('tag') || lower.includes('label')) return 'tag';
  return 'doc';
}

function normalizeEdgeKind(type: string): NetworkEdgeKind {
  if (VALID_EDGE_KINDS.has(type)) return type as NetworkEdgeKind;
  const lower = type.toLowerCase();
  if (lower.includes('link') || lower.includes('wiki') || lower.includes('internal')) return 'internal-link';
  if (lower.includes('table') || lower.includes('ref') || lower.includes('sheet')) return 'sheet-ref';
  if (lower.includes('tag')) return 'tag';
  if (lower.includes('embed')) return 'embed';
  return 'internal-link';
}

/**
 * Transform raw API network data into D3-ready NetworkNode[] and NetworkEdge[].
 * Computes degree (connection count) for each node.
 */
export function constructNetwork(data: ApiNetworkData): {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
} {
  // Build a set of valid node IDs
  const nodeIdSet = new Set(data.nodes.map((n) => n.id));

  // Count connections per node
  const degreeCounts = new Map<string, number>();
  data.edges.forEach((e) => {
    if (nodeIdSet.has(e.source) && nodeIdSet.has(e.target)) {
      degreeCounts.set(e.source, (degreeCounts.get(e.source) || 0) + 1);
      degreeCounts.set(e.target, (degreeCounts.get(e.target) || 0) + 1);
    }
  });

  // Build nodes
  const nodes: NetworkNode[] = data.nodes.map((apiNode) => ({
    id: apiNode.id,
    label: apiNode.label,
    kind: normalizeNodeKind(apiNode.type),
    degree: degreeCounts.get(apiNode.id) || 0,
    meta: apiNode.metadata,
  }));

  // Build edges (filter out edges referencing non-existent nodes)
  const edges: NetworkEdge[] = data.edges
    .filter((e) => nodeIdSet.has(e.source) && nodeIdSet.has(e.target))
    .map((apiEdge) => ({
      id: apiEdge.id,
      source: apiEdge.source,
      target: apiEdge.target,
      kind: normalizeEdgeKind(apiEdge.type),
      weight: apiEdge.weight ?? 1,
    }));

  return { nodes, edges };
}

/**
 * Extract a neighborhood subgraph centered on a given node.
 * Performs BFS up to the specified depth.
 */
export function extractNeighborhood(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  centerId: string,
  depth: number = 2
): { nodes: NetworkNode[]; edges: NetworkEdge[] } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adjacency = new Map<string, Set<string>>();

  // Build adjacency list
  edges.forEach((e) => {
    const sId = typeof e.source === 'string' ? e.source : e.source.id;
    const tId = typeof e.target === 'string' ? e.target : e.target.id;
    if (!adjacency.has(sId)) adjacency.set(sId, new Set());
    if (!adjacency.has(tId)) adjacency.set(tId, new Set());
    adjacency.get(sId)!.add(tId);
    adjacency.get(tId)!.add(sId);
  });

  // BFS
  const visited = new Set<string>();
  const queue: { id: string; dist: number }[] = [{ id: centerId, dist: 0 }];
  visited.add(centerId);

  while (queue.length > 0) {
    const { id, dist } = queue.shift()!;
    if (dist >= depth) continue;
    const neighbors = adjacency.get(id);
    if (!neighbors) continue;
    for (const nId of neighbors) {
      if (!visited.has(nId)) {
        visited.add(nId);
        queue.push({ id: nId, dist: dist + 1 });
      }
    }
  }

  // Filter nodes and edges
  const subNodes = nodes.filter((n) => visited.has(n.id));
  const subEdges = edges.filter((e) => {
    const sId = typeof e.source === 'string' ? e.source : e.source.id;
    const tId = typeof e.target === 'string' ? e.target : e.target.id;
    return visited.has(sId) && visited.has(tId);
  });

  return { nodes: subNodes, edges: subEdges };
}

/**
 * Generate mock network data for demo/development.
 */
export function generateMockNetwork(nodeCount: number = 20): {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
} {
  const kinds: NetworkNodeKind[] = ['doc', 'sheet', 'row', 'tag'];
  const edgeKinds: NetworkEdgeKind[] = ['internal-link', 'sheet-ref', 'tag', 'embed'];

  const nodes: NetworkNode[] = Array.from({ length: nodeCount }, (_, i) => ({
    id: `node-${i}`,
    label: `${kinds[i % kinds.length]} ${i}`,
    kind: kinds[i % kinds.length],
    degree: 0,
  }));

  const edges: NetworkEdge[] = [];
  for (let i = 1; i < nodeCount; i++) {
    // Connect each node to 1-3 random predecessors
    const numConnections = Math.min(i, 1 + Math.floor(Math.random() * 3));
    for (let j = 0; j < numConnections; j++) {
      const target = Math.floor(Math.random() * i);
      edges.push({
        id: `edge-${i}-${target}`,
        source: `node-${i}`,
        target: `node-${target}`,
        kind: edgeKinds[Math.floor(Math.random() * edgeKinds.length)],
        weight: 1 + Math.floor(Math.random() * 3),
      });
      nodes[i].degree++;
      nodes[target].degree++;
    }
  }

  return { nodes, edges };
}
