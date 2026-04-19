import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as d3 from 'd3';
import { useAtomValue, useSetAtom } from 'jotai';
import { networkNodesAtom, networkEdgesAtom, selectedNetworkNodeAtom, pickNetworkNodeAtom } from '../../shared/atoms/networkAtoms';
import useNetworkData from '../../shared/hooks/useNetworkData';
import type { NetworkNode, NetworkEdge, NetworkNodeKind, NetworkEdgeKind } from '../../shared/types/models';
import s from './NetworkView.module.css';

const NODE_COLORS: Record<NetworkNodeKind, string> = {
  doc: 'var(--c-graph-doc)',
  sheet: 'var(--c-graph-sheet)',
  row: 'var(--c-graph-row)',
  tag: 'var(--c-graph-tag)',
};

const NODE_LABELS: Record<NetworkNodeKind, string> = {
  doc: 'Документ',
  sheet: 'Таблица',
  row: 'Строка',
  tag: 'Тег',
};

const EDGE_STYLES: Record<NetworkEdgeKind, { dasharray: string; color: string }> = {
  'internal-link': { dasharray: '', color: 'rgba(52, 38, 49, 0.5)' },
  'sheet-ref': { dasharray: '8,4', color: 'rgba(59, 91, 219, 0.72)' },
  tag: { dasharray: '4,4', color: 'rgba(194, 123, 41, 0.72)' },
  embed: { dasharray: '2,2', color: 'rgba(22, 128, 91, 0.72)' },
};

export default function NetworkView() {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<d3.Simulation<NetworkNode, NetworkEdge> | null>(null);
  const navigate = useNavigate();
  const { docId } = useParams<{ docId: string }>();

  const nodes = useAtomValue(networkNodesAtom);
  const edges = useAtomValue(networkEdgesAtom);
  const selectedNodeId = useAtomValue(selectedNetworkNodeAtom);
  const pickNode = useSetAtom(pickNetworkNodeAtom);
  const { loading, fetchFullNetwork, fetchNeighborhood } = useNetworkData();

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    node: NetworkNode | null;
  }>({ visible: false, x: 0, y: 0, node: null });

  useEffect(() => {
    if (docId) {
      fetchNeighborhood(docId, 3);
    } else {
      fetchFullNetwork();
    }
  }, [docId, fetchFullNetwork, fetchNeighborhood]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || nodes.length === 0) return;

    const svg = d3.select(svgRef.current);
    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width} ${height}`);

    const defs = svg.append('defs');
    Object.entries(EDGE_STYLES).forEach(([kind, style]) => {
      defs
        .append('marker')
        .attr('id', `arrow-${kind}`)
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 20)
        .attr('refY', 0)
        .attr('markerWidth', 6)
        .attr('markerHeight', 6)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,-5L10,0L0,5')
        .attr('fill', style.color);
    });

    const zoomG = svg.append('g').attr('class', 'zoom-layer');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        zoomG.attr('transform', event.transform);
      });

    svg.call(zoom);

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
          .distance(104)
          .strength(0.46),
      )
      .force('charge', d3.forceManyBody().strength(-310))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(32))
      .force('x', d3.forceX(width / 2).strength(0.05))
      .force('y', d3.forceY(height / 2).strength(0.05));

    simulationRef.current = simulation;

    const linkGroup = zoomG.append('g').attr('class', 'links');

    const link = linkGroup
      .selectAll<SVGLineElement, NetworkEdge>('line')
      .data(simEdges)
      .join('line')
      .attr('class', s.netEdge)
      .attr('stroke', (d) => EDGE_STYLES[d.kind]?.color || 'rgba(52, 38, 49, 0.5)')
      .attr('stroke-width', (d) => Math.max(1, d.weight || 1))
      .attr('stroke-dasharray', (d) => EDGE_STYLES[d.kind]?.dasharray || '')
      .attr('marker-end', (d) => `url(#arrow-${d.kind})`);

    const nodeGroup = zoomG.append('g').attr('class', 'nodes');

    const nodeG = nodeGroup
      .selectAll<SVGGElement, NetworkNode>('g')
      .data(simNodes)
      .join('g')
      .attr('class', s.netNodeGroup)
      .attr('cursor', 'pointer');

    nodeG
      .append('circle')
      .attr('class', s.netNode)
      .attr('r', (d) => Math.max(8, Math.min(24, 6 + (d.degree || 1) * 2)))
      .attr('fill', (d) => NODE_COLORS[d.kind] || '#999')
      .attr('stroke', (d) => (d.id === selectedNodeId ? '#20151d' : 'rgba(255, 255, 255, 0.95)'))
      .attr('stroke-width', (d) => (d.id === selectedNodeId ? 3 : 2))
      .attr('opacity', 0.94);

    nodeG
      .append('text')
      .attr('class', s.netNodeLabel)
      .attr('dy', (d) => Math.max(8, 6 + (d.degree || 1) * 2) + 14)
      .attr('text-anchor', 'middle')
      .attr('font-size', '11px')
      .attr('fill', '#342631')
      .attr('pointer-events', 'none')
      .text((d) => {
        const maxLen = 16;
        return d.label.length > maxLen
          ? `${d.label.slice(0, maxLen)}...`
          : d.label;
      });

    const drag = d3
      .drag<SVGGElement, NetworkNode>()
      .on('start', (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });

    nodeG.call(drag);

    nodeG
      .on('mouseenter', (event, d) => {
        const [x, y] = d3.pointer(event, container);
        setTooltip({ visible: true, x, y, node: d });
        link.attr('opacity', (l) => {
          const src = typeof l.source === 'object' ? l.source.id : l.source;
          const tgt = typeof l.target === 'object' ? l.target.id : l.target;
          return src === d.id || tgt === d.id ? 1 : 0.12;
        });
        nodeG.select('circle').attr('opacity', (n) => {
          if (n.id === d.id) return 1;
          const connected = simEdges.some((e) => {
            const src = typeof e.source === 'object' ? e.source.id : e.source;
            const tgt = typeof e.target === 'object' ? e.target.id : e.target;
            return (src === d.id && tgt === n.id) || (tgt === d.id && src === n.id);
          });
          return connected ? 0.92 : 0.18;
        });
      })
      .on('mouseleave', () => {
        setTooltip({ visible: false, x: 0, y: 0, node: null });
        link.attr('opacity', 1);
        nodeG.select('circle').attr('opacity', 0.94);
      });

    nodeG.on('click', (_event, d) => {
      pickNode(d.id);
      if (d.kind === 'doc') {
        navigate(`/wiki/${d.id}`);
      } else if (d.kind === 'sheet') {
        window.open(`/tables/${d.id}`, '_blank');
      }
    });

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (typeof d.source === 'object' ? d.source.x ?? 0 : 0))
        .attr('y1', (d) => (typeof d.source === 'object' ? d.source.y ?? 0 : 0))
        .attr('x2', (d) => (typeof d.target === 'object' ? d.target.x ?? 0 : 0))
        .attr('y2', (d) => (typeof d.target === 'object' ? d.target.y ?? 0 : 0));

      nodeG.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [nodes, edges, selectedNodeId, navigate, pickNode]);

  return (
    <div className={s.netViewContainer} ref={containerRef}>
      <div className={s.netHeader}>
        <div>
          <span className={s.netKicker}>Knowledge map</span>
          <h2 className={s.netTitle}>Граф знаний</h2>
          <p className={s.netSubtitle}>Показывает, как документы, таблицы и ссылки соединяются в одном пространстве.</p>
        </div>
        <div className={s.netLegend}>
          {Object.entries(NODE_COLORS).map(([kind, color]) => (
            <span key={kind} className={s.legendItem}>
              <span className={s.legendDot} style={{ backgroundColor: color }} />
              <span className={s.legendLabel}>{NODE_LABELS[kind as NetworkNodeKind]}</span>
            </span>
          ))}
        </div>
      </div>

      {loading && (
        <div className={s.netLoading}>
          <div className={s.netSpinner} />
          <span>Загрузка графа...</span>
        </div>
      )}

      <svg ref={svgRef} className={s.netSvg} />

      {tooltip.visible && tooltip.node && (
        <div
          className={s.netTooltip}
          style={{ left: tooltip.x + 12, top: tooltip.y - 12 }}
        >
          <div className={s.tooltipTitle}>{tooltip.node.label}</div>
          <div className={s.tooltipKind}>
            <span
              className={s.tooltipDot}
              style={{ backgroundColor: NODE_COLORS[tooltip.node.kind] }}
            />
            {NODE_LABELS[tooltip.node.kind]}
          </div>
          <div className={s.tooltipDegree}>{tooltip.node.degree} связей</div>
        </div>
      )}
    </div>
  );
}
