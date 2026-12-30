import type { ThemeRuntimePalette } from '../../utils/theme';
import { NODE_H, NODE_W, type GraphEdge, type GraphNodeMeta, truncateTitle } from './constellationTypes';

export interface ConstellationEdgesProps {
  edges: GraphEdge[];
  positions: Record<string, { x: number; y: number }>;
  metaById: Map<string, GraphNodeMeta>;
  layoutMode: 'constellation' | 'flow';
  focusId: string | null;
  upstreamEdges: Set<string>;
  downstreamEdges: Set<string>;
}

export function ConstellationEdges({
  edges,
  positions,
  metaById,
  layoutMode,
  focusId,
  upstreamEdges,
  downstreamEdges
}: ConstellationEdgesProps) {
  return (
    <>
      {edges.map((e, idx) => {
        const p1 = positions[e.from];
        const p2 = positions[e.to];
        const dstMeta = metaById.get(e.to);
        if (!p1 || !p2 || !dstMeta) return null;

        const key = `${e.from}->${e.to}`;
        const isUp = upstreamEdges.has(key);
        const isDown = downstreamEdges.has(key);
        const isHighlighted = isUp || isDown;
        const dimmed = focusId !== null && !isHighlighted;

        let d: string;
        if (layoutMode === 'flow') {
          const x1 = p1.x + NODE_W / 2;
          const y1 = p1.y;
          const x2 = p2.x - NODE_W / 2;
          const y2 = p2.y;
          const midX = (x1 + x2) / 2;
          d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
        } else {
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const cx = (p1.x + p2.x) / 2 - dy * 0.14;
          const cy = (p1.y + p2.y) / 2 + dx * 0.14;
          d = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;
        }

        const baseStroke = isUp
          ? '#fbbf24'
          : isDown
          ? '#34d399'
          : dstMeta.status === 'mastered'
          ? 'rgba(251, 191, 36, 0.36)'
          : dstMeta.status === 'discovered'
          ? 'rgba(52, 211, 153, 0.28)'
          : dstMeta.status === 'craftable'
          ? 'rgba(245, 158, 11, 0.32)'
          : 'rgba(100, 116, 139, 0.17)';

        return (
          <g key={`${key}-${idx}`} opacity={dimmed ? 0.12 : 1}>
            <path d={d} fill="none" stroke={baseStroke} strokeWidth={isHighlighted ? 2.5 : 1.25} />
            {isHighlighted && (
              <path
                d={d}
                fill="none"
                stroke={isUp ? '#fde68a' : '#6ee7b7'}
                strokeWidth={2.4}
                strokeLinecap="round"
                opacity={0.95}
                className="constellation-edge-flow-fast"
              />
            )}
          </g>
        );
      })}
    </>
  );
}

export interface ConstellationNodeProps {
  node: GraphNodeMeta;
  pos: { x: number; y: number };
  fullTitle: string;
  layoutMode: 'constellation' | 'flow';
  isFocus: boolean;
  isAncestor: boolean;
  isDescendant: boolean;
  isRecent: boolean;
  dimmed: boolean;
  isLightMode: boolean;
  svgPalette: ThemeRuntimePalette;
  onHover: (id: string | null) => void;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  onDoubleClick: (id: string) => void;
  onSelect: (id: string) => void;
}

export function ConstellationNode({
  node,
  pos,
  fullTitle,
  layoutMode,
  isFocus,
  isAncestor,
  isDescendant,
  isRecent,
  dimmed,
  isLightMode,
  svgPalette,
  onHover,
  onPointerDown,
  onDoubleClick,
  onSelect
}: ConstellationNodeProps) {
  const title = truncateTitle(fullTitle, 20);
  let starColor = isLightMode ? '#64748b' : '#475569';
  let pillFill = isLightMode ? 'rgba(255, 255, 255, 0.94)' : 'rgba(15, 23, 42, 0.88)';
  let pillStroke = svgPalette.graphNodeStroke;
  let textFill = svgPalette.graphLabelMuted;
  let strokeDasharray: string | undefined;

  if (node.status === 'mastered') {
    starColor = isLightMode ? '#d97706' : '#fbbf24';
    pillFill = isLightMode ? 'rgba(254, 243, 199, 0.96)' : 'rgba(120, 53, 15, 0.52)';
    pillStroke = starColor;
    textFill = isLightMode ? '#92400e' : '#fef3c7';
  } else if (node.status === 'discovered') {
    starColor =
      node.card.category === 'axiom'
        ? isLightMode ? '#0284c7' : '#38bdf8'
        : node.card.category === 'catalyst'
        ? isLightMode ? '#d97706' : '#f59e0b'
        : isLightMode ? '#059669' : '#34d399';
    pillFill =
      node.card.category === 'axiom'
        ? isLightMode ? 'rgba(224, 242, 254, 0.96)' : 'rgba(12, 74, 110, 0.52)'
        : node.card.category === 'catalyst'
        ? isLightMode ? 'rgba(254, 243, 199, 0.96)' : 'rgba(120, 53, 15, 0.45)'
        : isLightMode ? 'rgba(209, 250, 229, 0.96)' : 'rgba(6, 78, 59, 0.56)';
    pillStroke = starColor;
    textFill = svgPalette.graphLabel;
  } else if (node.status === 'craftable') {
    starColor = isLightMode ? '#d97706' : '#f59e0b';
    pillFill = isLightMode ? 'rgba(255, 251, 235, 0.96)' : 'rgba(120, 53, 15, 0.28)';
    pillStroke = starColor;
    textFill = isLightMode ? '#b45309' : '#fde68a';
    strokeDasharray = '4 3';
  }

  const isGlowing = isFocus || isRecent || node.status === 'mastered' || node.status === 'craftable';

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={fullTitle}
      transform={`translate(${pos.x}, ${pos.y})`}
      opacity={dimmed ? 0.18 : 1}
      className="cursor-pointer transition-opacity duration-150 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      onPointerDown={(e) => onPointerDown(e, node.id)}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick(node.id);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(node.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(node.id);
        }
      }}
    >
      {(node.status === 'craftable' || isRecent) && (
        <circle
          cx={0}
          cy={layoutMode === 'constellation' ? -14 : 0}
          r={layoutMode === 'constellation' ? 16 : 26}
          fill="none"
          stroke={isRecent ? '#34d399' : '#fbbf24'}
          strokeWidth={1.8}
          className="constellation-pulse pointer-events-none"
        />
      )}

      {layoutMode === 'constellation' && (
        <g transform="translate(0, -14)">
          {isGlowing && (
            <circle
              r={11.5}
              fill={
                node.status === 'discovered' && node.card.category === 'theorem'
                  ? '#34d399'
                  : '#fbbf24'
              }
              fillOpacity={isLightMode ? 0.14 : 0.2}
              className="pointer-events-none"
            />
          )}
          {node.card.category === 'axiom' ? (
            <polygon
              points="0,-8 7,0 0,8 -7,0"
              fill={starColor}
              stroke={isFocus ? (isLightMode ? '#0f172a' : '#ffffff') : '#0f172a'}
              strokeWidth={1.2}
            />
          ) : node.card.category === 'catalyst' ? (
            <polygon
              points="0,-9 2.6,-2.6 9,0 2.6,2.6 0,9 -2.6,2.6 -9,0 -2.6,-2.6"
              fill={starColor}
              stroke={isFocus ? (isLightMode ? '#0f172a' : '#ffffff') : '#0f172a'}
              strokeWidth={1}
            />
          ) : (
            <>
              {node.status === 'mastered' && (
                <circle
                  r={10.5}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth={1.2}
                  strokeOpacity={0.75}
                />
              )}
              <circle
                r={isFocus ? 7.5 : 6.2}
                fill={starColor}
                stroke={isFocus ? (isLightMode ? '#0f172a' : '#ffffff') : '#0f172a'}
                strokeWidth={1.4}
              />
            </>
          )}
        </g>
      )}

      <rect
        x={-NODE_W / 2}
        y={layoutMode === 'constellation' ? -2 : -NODE_H / 2}
        width={NODE_W}
        height={layoutMode === 'constellation' ? 32 : NODE_H}
        rx={9}
        fill={pillFill}
        stroke={
          isFocus
            ? isLightMode ? '#0f172a' : '#ffffff'
            : isAncestor
            ? '#fbbf24'
            : isDescendant
            ? '#34d399'
            : pillStroke
        }
        strokeWidth={isFocus || isAncestor || isDescendant || isRecent ? 2 : 1.15}
        strokeDasharray={strokeDasharray}
      />

      {layoutMode === 'constellation' ? (
        <>
          <text
            x={0}
            y={11}
            textAnchor="middle"
            fill={svgPalette.graphLabelMuted}
            fontSize={8.5}
            fontWeight={700}
          >
            {node.card.chapterRef}
            {node.status === 'mastered' ? ' ★' : node.status === 'craftable' ? ' ✦' : ''}
          </text>
          <text x={0} y={24} textAnchor="middle" fill={textFill} fontSize={10.5} fontWeight={700}>
            {node.status === 'locked' ? `🔒 ${title}` : title}
          </text>
        </>
      ) : (
        <>
          <text
            x={-NODE_W / 2 + 9}
            y={-NODE_H / 2 + 15}
            fill={svgPalette.graphLabelMuted}
            fontSize={9}
            fontWeight={600}
          >
            {node.card.chapterRef}
            {node.status === 'mastered' ? ' ★' : node.status === 'craftable' ? ' ✦' : ''}
          </text>
          <text
            x={-NODE_W / 2 + 9}
            y={-NODE_H / 2 + 31}
            fill={textFill}
            fontSize={10.8}
            fontWeight={700}
          >
            {node.status === 'locked' ? `🔒 ${title}` : title}
          </text>
        </>
      )}
    </g>
  );
}
