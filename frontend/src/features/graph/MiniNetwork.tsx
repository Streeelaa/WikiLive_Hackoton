import { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { useAtomValue, useSetAtom } from 'jotai';
import { activeDocIdAtom } from '../../shared/atoms/documentAtoms';
import { networkNodesAtom, networkEdgesAtom, loadNeighborsAtom } from '../../shared/atoms/networkAtoms';
import type { NetworkNode, NetworkEdge, NetworkNodeKind } from '../../shared/types/models';
import { useNavigate } from 'react-router-dom';
import s from './MiniNetwork.module.css';

const NODE_COLORS: Record<NetworkNodeKind, string> = {
  doc: '#FF0032',
  sheet: '#2563EB',
  row: '#16A34A',
  tag: '#D97706',
};

export default function MiniNetwork() {
  const svgRef = useRef<SVGSVGElement>(null);
  const navigate = useNavigate();
  const activeDocId = useAtomValue(activeDocIdAtom);
  const nodes = useAtomValue(networkNodesAtom);
  const edges = useAtomValue(networkEdgesAtom);
  const loadNeighbors = useSetAtom(loadNeighborsAtom);

  useEffect(() => {
    if (activeDocId) {
      loadNeighbors(activeDocId);
    }
  }, [activeDocId, loadNeighbors]);

  useEffect(() => {
    if (!svgRef.current || nodes.length === 0) return;

    const svg = d3.select(svgRef.current);
    const width = 240;
    const height = 180;

    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width} ${height}`);

    const simNodes: NetworkNode[] = nodes.map((n) => ({ ...n }));
    const simEdges: NetworkEdge[] = edges.map((e) => ({
      ...e,
      source: typeof e.source === 'string' ? e.source : e.source.id,
      target: typeof e.target === 'string' ? e.target : e.target.id,
    }));

    const simulation = d3
      .forceSimulation<NetworkNode>(simNodes)
      .force(
        'link',
        d3
          .forceLink<NetworkNode, NetworkEdge>(simEdges)
          .id((d) => d.id)
          .distance(40)
          .strength(0.8)
      )
      .force('charge', d3.forceManyBody().strength(-100))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(15));

    const link = svg
      .append('g')
      .selectAll<SVGLineElement, NetworkEdge>('line')
      .data(simEdges)
      .join('line')
      .attr('stroke', '#ccc')
      .attr('stroke-width', 1);

    const node = svg
      .append('g')
      .selectAll<SVGCircleElement, NetworkNode>('circle')
      .data(simNodes)
      .join('circle')
      .attr('r', (d) => (d.id === activeDocId ? 8 : 5))
      .attr('fill', (d) => NODE_COLORS[d.kind] || '#999')
      .attr('stroke', (d) => (d.id === activeDocId ? '#000' : '#fff'))
      .attr('stroke-width', (d) => (d.id === activeDocId ? 2 : 1))
      .attr('cursor', 'pointer')
      .on('click', (_event, d) => {
        if (d.kind === 'doc') {
          navigate(`/wiki/${d.id}`);
        }
      });

    svg
      .append('g')
      .selectAll<SVGTextElement, NetworkNode>('text')
      .data(simNodes.filter((n) => n.id === activeDocId))
      .join('text')
      .attr('font-size', '9px')
      .attr('fill', '#333')
      .attr('text-anchor', 'middle')
      .attr('dy', -12)
      .attr('pointer-events', 'none')
      .text((d) => (d.label.length > 12 ? d.label.slice(0, 12) + '...' : d.label));

    node.append('title').text((d) => d.label);

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (typeof d.source === 'object' ? d.source.x ?? 0 : 0))
        .attr('y1', (d) => (typeof d.source === 'object' ? d.source.y ?? 0 : 0))
        .attr('x2', (d) => (typeof d.target === 'object' ? d.target.x ?? 0 : 0))
        .attr('y2', (d) => (typeof d.target === 'object' ? d.target.y ?? 0 : 0));

      node.attr('cx', (d) => d.x ?? 0).attr('cy', (d) => d.y ?? 0);

      svg
        .selectAll<SVGTextElement, NetworkNode>('text')
        .attr('x', (d) => d.x ?? 0)
        .attr('y', (d) => d.y ?? 0);
    });

    return () => {
      simulation.stop();
    };
  }, [nodes, edges, activeDocId, navigate]);

  return (
    <div className={s.netMinimap}>
      <div className={s.netMinimapHeader}>
        <span className={s.netMinimapTitle}>Doc Network</span>
        <button
          className={s.netMinimapExpandBtn}
          onClick={() => navigate(activeDocId ? `/graph/${activeDocId}` : '/graph')}
          title="Open full graph"
        >
          {'\u2197'}
        </button>
      </div>
      <svg ref={svgRef} className={s.netMinimapSvg} />
      {nodes.length === 0 && (
        <div className={s.netMinimapEmpty}>No connections yet</div>
      )}
    </div>
  );
}
