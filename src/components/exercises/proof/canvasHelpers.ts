import { getThemeRuntimePalette } from '../../../utils/theme';

export interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

export interface CanvasStroke {
  points: StrokePoint[];
  color: string;
  size: number;
  isEraser: boolean;
}

export const PEN_COLORS = [
  { id: 'chalk', hex: '#f8fafc', label: 'Chalk' },
  { id: 'gold', hex: '#fbbf24', label: 'Amber' },
  { id: 'sky', hex: '#38bdf8', label: 'Sky' },
  { id: 'emerald', hex: '#34d399', label: 'Emerald' }
];

export const LATEX_CHIPS = [
  { label: '∀', insert: '\\forall ' },
  { label: '∃', insert: '\\exists ' },
  { label: 'ε', insert: '\\varepsilon' },
  { label: '⇒', insert: '\\Rightarrow' },
  { label: '⇔', insert: '\\iff' },
  { label: '∈', insert: '\\in ' },
  { label: '≤', insert: '\\le ' },
  { label: '∑', insert: '\\sum_{k=1}^{n} ' },
  { label: 'lim', insert: '\\lim_{n \\to \\infty} ' },
  { label: 'ℝ', insert: '\\mathbb{R}' }
];

export function drawSegmentOnContext(
  ctx: CanvasRenderingContext2D,
  stroke: CanvasStroke,
  idx: number,
  inkDefault: string
) {
  const resolvedColor = stroke.isEraser
    ? '#000000'
    : stroke.color === '#f8fafc'
    ? inkDefault
    : stroke.color;
  ctx.save();
  ctx.globalCompositeOperation = stroke.isEraser ? 'destination-out' : 'source-over';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = resolvedColor;

  const cur = stroke.points[idx];
  const prev = stroke.points[idx - 1];
  if (!prev) {
    ctx.fillStyle = resolvedColor;
    ctx.beginPath();
    ctx.arc(cur.x, cur.y, Math.max(1, stroke.size * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const prev2 = idx >= 2 ? stroke.points[idx - 2] : prev;
  const startX = (prev2.x + prev.x) / 2;
  const startY = (prev2.y + prev.y) / 2;
  const endX = (prev.x + cur.x) / 2;
  const endY = (prev.y + cur.y) / 2;
  const pressureScale = stroke.isEraser ? 1 : 0.65 + cur.p * 0.85;
  ctx.lineWidth = Math.max(1.2, stroke.size * pressureScale);
  ctx.beginPath();
  ctx.moveTo(idx === 1 ? prev.x : startX, idx === 1 ? prev.y : startY);
  ctx.quadraticCurveTo(prev.x, prev.y, endX, endY);
  ctx.stroke();
  ctx.restore();
}

export function drawStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: CanvasStroke[],
  width: number,
  height: number,
  transparentBg: boolean,
  palette = getThemeRuntimePalette()
) {
  ctx.clearRect(0, 0, width, height);
  if (!transparentBg) {
    ctx.fillStyle = palette.canvasBg;
    ctx.fillRect(0, 0, width, height);
  }

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    if (stroke.points.length === 1) {
      drawSegmentOnContext(ctx, stroke, 0, palette.canvasInkDefault);
      continue;
    }
    for (let i = 1; i < stroke.points.length; i++) {
      drawSegmentOnContext(ctx, stroke, i, palette.canvasInkDefault);
    }
  }
}
