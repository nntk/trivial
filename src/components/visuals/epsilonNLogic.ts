export type SeqId = 'rational' | 'alternating' | 'oscillating' | 'harmonic';

export interface SeqDef {
  id: SeqId;
  label: string;
  limit: number | null;
  fn: (n: number) => number;
  yMin: number;
  yMax: number;
}

export const N_MAX = 32;

export const SEQUENCES: SeqDef[] = [
  {
    id: 'rational',
    label: 'aₙ = (2n + 1)/(n + 3)',
    limit: 2,
    fn: (n) => (2 * n + 1) / (n + 3),
    yMin: 0.4,
    yMax: 2.3
  },
  {
    id: 'alternating',
    label: 'aₙ = (-1)ⁿ / n',
    limit: 0,
    fn: (n) => ((-1) ** n) / n,
    yMin: -1.1,
    yMax: 1.1
  },
  {
    id: 'oscillating',
    label: 'aₙ = (-1)ⁿ (divergent)',
    limit: null,
    fn: (n) => (-1) ** n,
    yMin: -1.4,
    yMax: 1.4
  },
  {
    id: 'harmonic',
    label: 'Hₙ = Σ 1/k (divergent)',
    limit: null,
    fn: (n) => {
      let s = 0;
      for (let k = 1; k <= n; k++) s += 1 / k;
      return s;
    },
    yMin: 0.5,
    yMax: 4.5
  }
];

export interface EpsilonNComputedState {
  seq: SeqDef;
  targetL: number;
  points: Array<{ n: number; val: number; ok: boolean }>;
  tailMaxSpread: number;
  visibleTailInsideTube: boolean;
  showFiniteTube: boolean;
  divergentInsideTube: boolean;
}

/** Pure evaluator exported for unit testing and plot/status consistency. */
export function evaluateEpsilonNState(params: {
  seqId: SeqId;
  eps: number;
  nThresh: number;
  cauchyMode: boolean;
}): EpsilonNComputedState {
  const { seqId, eps, nThresh, cauchyMode } = params;
  const seq = SEQUENCES.find((s) => s.id === seqId) ?? SEQUENCES[0];
  const targetL = seq.limit ?? 0;
  const showFiniteTube = !cauchyMode && seq.id !== 'harmonic';

  const points: Array<{ n: number; val: number; ok: boolean }> = [];
  for (let n = 1; n <= N_MAX; n++) {
    const val = seq.fn(n);
    const ok = showFiniteTube ? Math.abs(val - targetL) < eps : false;
    points.push({ n, val, ok });
  }

  const tail = points.filter((p) => p.n >= nThresh);
  const tailVals = tail.map((p) => p.val);
  const tailMaxSpread = tailVals.length === 0 ? 0 : Math.max(...tailVals) - Math.min(...tailVals);

  const visibleTailInsideTube = cauchyMode
    ? tailMaxSpread < eps
    : showFiniteTube
    ? tail.every((p) => Math.abs(p.val - targetL) < eps)
    : false;

  const divergentInsideTube = !cauchyMode && seq.limit === null && visibleTailInsideTube;

  return {
    seq,
    targetL,
    points,
    tailMaxSpread,
    visibleTailInsideTube,
    showFiniteTube,
    divergentInsideTube
  };
}
