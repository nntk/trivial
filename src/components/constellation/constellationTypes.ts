import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import type { MathCard } from '../../types';
import type { TheoremNodeStatus } from '../../utils/mastery';

export interface GraphNodeMeta {
  id: string;
  card: MathCard;
  stageIndex: number;
  stageId: string;
  depth: number;
  status: TheoremNodeStatus;
  linkedExerciseCount: number;
  flowX: number;
  flowY: number;
  clusterX: number;
  clusterY: number;
}

export interface SimNode extends SimulationNodeDatum {
  id: string;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
}

export interface SimLink extends SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
}

export interface GraphEdge {
  from: string;
  to: string;
}

export interface ClusterInfo {
  stageId: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  color: string;
}

export const NODE_W = 148;
export const NODE_H = 44;
export const FLOW_COL_GAP = 210;
export const FLOW_ROW_GAP = 66;
export const PAD_X = 64;
export const PAD_Y = 64;

export const CLUSTER_COLORS = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#f472b6',
  '#2dd4bf',
  '#fb923c',
  '#818cf8'
];

// Deterministic ambient starfield for deep-space celestial feel
export const BG_STARS = Array.from({ length: 44 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.5) * 43758.5453;
  const rx = s1 - Math.floor(s1);
  const ry = s2 - Math.floor(s2);
  return {
    id: i,
    xPct: (rx * 100).toFixed(2),
    yPct: (ry * 100).toFixed(2),
    r: i % 5 === 0 ? 1.6 : i % 3 === 0 ? 1.15 : 0.8,
    delay: `${((i * 0.37) % 4.5).toFixed(2)}s`
  };
});

export function truncateTitle(raw: string, maxLen = 20): string {
  const clean = raw.replace(/\$/g, '').replace(/\\[a-zA-Z]+/g, '').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function hashAngle(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 360) * (Math.PI / 180);
}
