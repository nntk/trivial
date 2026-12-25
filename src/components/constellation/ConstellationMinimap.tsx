import type { MouseEvent } from 'react';
import type { GraphNodeMeta } from './constellationTypes';

export interface ConstellationMinimapProps {
  nodeMetas: GraphNodeMeta[];
  positions: Record<string, { x: number; y: number }>;
  worldW: number;
  worldH: number;
  svgW: number;
  svgH: number;
  pan: { x: number; y: number };
  zoom: number;
  onPanTo: (nextPan: { x: number; y: number }) => void;
}

const MINI_W = 148;
const MINI_H = 92;

export function ConstellationMinimap({
  nodeMetas,
  positions,
  worldW,
  worldH,
  svgW,
  svgH,
  pan,
  zoom,
  onPanTo
}: ConstellationMinimapProps) {
  const miniScale = Math.min((MINI_W - 10) / worldW, (MINI_H - 10) / worldH);
  const viewRectX = (-pan.x / zoom) * miniScale + 5;
  const viewRectY = (-pan.y / zoom) * miniScale + 5;
  const viewRectW = (svgW / zoom) * miniScale;
  const viewRectH = (svgH / zoom) * miniScale;

  const handleMinimapClick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = (e.clientX - rect.left - 5) / miniScale;
    const my = (e.clientY - rect.top - 5) / miniScale;
    onPanTo({
      x: Math.round(svgW / 2 - mx * zoom),
      y: Math.round(svgH / 2 - my * zoom)
    });
  };

  return (
    <div className="hidden sm:block absolute bottom-3 left-3 rounded-xl bg-slate-950/85 border border-slate-800/90 p-1 shadow-xl backdrop-blur-md">
      <svg
        width={MINI_W}
        height={MINI_H}
        className="cursor-crosshair block"
        onClick={handleMinimapClick}
      >
        {nodeMetas.map((m) => {
          const p = positions[m.id];
          if (!p) return null;
          const fill =
            m.status === 'mastered'
              ? '#fbbf24'
              : m.status === 'discovered'
              ? '#34d399'
              : m.status === 'craftable'
              ? '#f59e0b'
              : '#475569';
          return (
            <circle
              key={`mini-${m.id}`}
              cx={p.x * miniScale + 5}
              cy={p.y * miniScale + 5}
              r={m.status === 'craftable' ? 2.4 : 1.7}
              fill={fill}
            />
          );
        })}
        <rect
          x={Math.max(1, viewRectX)}
          y={Math.max(1, viewRectY)}
          width={Math.min(MINI_W - 2, Math.max(14, viewRectW))}
          height={Math.min(MINI_H - 2, Math.max(10, viewRectH))}
          rx={3}
          fill="rgba(56, 189, 248, 0.12)"
          stroke="#38bdf8"
          strokeWidth={1}
        />
      </svg>
    </div>
  );
}
