/**
 * networkResolver — builds a knowledge network from cross_refs + docs.
 * Provides full-network and BFS neighbourhood queries.
 */

import { pgPool } from '../database.js';

function query<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return pgPool.query<T>(sql, params);
}


export interface NetworkNode {
  id: string;
  title: string;
  slug: string;
  spaceId: string;
  /** Number of incoming references (for sizing). */
  inDegree: number;
}

export interface NetworkEdge {
  source: string;
  target: string;
}

export interface Network {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
}

/**
 * Build the full knowledge network for a space.
 * Returns nodes (documents) and edges (references) that are not soft-deleted.
 */
export async function resolveNetwork(spaceId: string): Promise<Network> {
  const nodeRows = await query<{
    id: string;
    title: string;
    slug: string;
    space_id: string;
    in_degree: string;
  }>(
    `SELECT d.id, d.title, d.slug, d.space_id,
            COALESCE(sub.cnt, 0) AS in_degree
     FROM docs d
     LEFT JOIN (
       SELECT target_id, COUNT(*) AS cnt
       FROM cross_refs
       GROUP BY target_id
     ) sub ON sub.target_id = d.id
     WHERE d.space_id = $1 AND d.deleted_at IS NULL
     ORDER BY d.title`,
    [spaceId],
  );

  const edgeRows = await query<{ source_id: string; target_id: string }>(
    `SELECT cr.source_id, cr.target_id
     FROM cross_refs cr
     JOIN docs s ON s.id = cr.source_id AND s.deleted_at IS NULL
     JOIN docs t ON t.id = cr.target_id AND t.deleted_at IS NULL
     WHERE s.space_id = $1`,
    [spaceId],
  );

  const nodes: NetworkNode[] = nodeRows.rows.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    title: String(r.title),
    slug: String(r.slug),
    spaceId: String(r.space_id),
    inDegree: Number(r.in_degree),
  }));

  const edges: NetworkEdge[] = edgeRows.rows.map((r: Record<string, unknown>) => ({
    source: String(r.source_id),
    target: String(r.target_id),
  }));

  return { nodes, edges };
}

/**
 * BFS neighbourhood around a document.
 *
 * @param docId  — starting document UUID
 * @param hops   — how many hops to traverse (default 2)
 */
export async function resolveNeighbors(
  docId: string,
  hops: number = 2,
): Promise<Network> {
  const traversal = await query<{
    id: string;
    title: string;
    slug: string;
    space_id: string;
    lvl: number;
  }>(
    `WITH RECURSIVE bfs AS (
       SELECT d.id, d.title, d.slug, d.space_id, 0 AS lvl
       FROM docs d
       WHERE d.id = $1 AND d.deleted_at IS NULL

       UNION

       SELECT d2.id, d2.title, d2.slug, d2.space_id, bfs.lvl + 1
       FROM bfs
       JOIN (
         SELECT source_id AS from_id, target_id AS to_id FROM cross_refs
         UNION ALL
         SELECT target_id AS from_id, source_id AS to_id FROM cross_refs
       ) refs ON refs.from_id = bfs.id
       JOIN docs d2 ON d2.id = refs.to_id AND d2.deleted_at IS NULL
       WHERE bfs.lvl < $2
     )
     SELECT DISTINCT ON (id) id, title, slug, space_id, lvl
     FROM bfs
     ORDER BY id, lvl`,
    [docId, hops],
  );

  const reachableIds = new Set(traversal.rows.map((r: Record<string, unknown>) => String(r.id)));

  const edgeRows = await query<{ source_id: string; target_id: string }>(
    `SELECT source_id, target_id
     FROM cross_refs
     WHERE source_id = ANY($1) AND target_id = ANY($1)`,
    [Array.from(reachableIds)],
  );

  const degreeMap = new Map<string, number>();
  for (const row of edgeRows.rows) {
    degreeMap.set(row.target_id, (degreeMap.get(row.target_id) ?? 0) + 1);
  }

  const nodes: NetworkNode[] = traversal.rows.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    title: String(r.title),
    slug: String(r.slug),
    spaceId: String(r.space_id),
    inDegree: degreeMap.get(String(r.id)) ?? 0,
  }));

  const edges: NetworkEdge[] = edgeRows.rows.map((r: Record<string, unknown>) => ({
    source: String(r.source_id),
    target: String(r.target_id),
  }));

  return { nodes, edges };
}
