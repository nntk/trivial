import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { playDiscovery, playFizzle } from '../../utils/sfx';

type SeqId = 'rational' | 'alternating' | 'oscillating' | 'harmonic';

interface SeqDef {
  id: SeqId;
  label: string;
  limit: number | null;
  fn: (n: number) => number;
  yMin: number;
  yMax: number;
}

const SEQUENCES: SeqDef[] = [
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

export interface EpsilonNSequenceLabProps {
  completedChallenges: Set<string>;
  t: Record<string, string>;
  onCompleteChallenge: (challengeKey: string, xpReward?: number) => void;
}

const N_MAX = 32;
const W = 560;
const H = 220;
const PAD = { l: 42, r: 16, t: 16, b: 28 };

export function EpsilonNSequenceLab({
  completedChallenges,
  t,
  onCompleteChallenge
}: EpsilonNSequenceLabProps) {
  const [seqId, setSeqId] = useState<SeqId>('rational');
  const [eps, setEps] = useState<number>(0.25);
  const [nThresh, setNThresh] = useState<number>(10);
  const [cauchyMode, setCauchyMode] = useState<boolean>(false);
  const [challengeIdx, setChallengeIdx] = useState<0 | 1 | 2>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const seq = SEQUENCES.find((s) => s.id === seqId) ?? SEQUENCES[0];
  const targetL = seq.limit ?? 0;

  const points = useMemo(() => {
    const out: Array<{ n: number; val: number; ok: boolean }> = [];
    for (let n = 1; n <= N_MAX; n++) {
      const val = seq.fn(n);
      const ok = !cauchyMode
        ? seq.limit !== null && Math.abs(val - targetL) < eps
        : true;
      out.push({ n, val, ok });
    }
    return out;
  }, [seq, targetL, eps, cauchyMode]);

  const tailMaxSpread = useMemo(() => {
    const tail = points.filter((p) => p.n >= nThresh).map((p) => p.val);
    if (tail.length === 0) return 0;
    return Math.max(...tail) - Math.min(...tail);
  }, [points, nThresh]);

  const tailInsideTube = useMemo(() => {
    if (seq.limit === null) return false;
    if (cauchyMode) return tailMaxSpread < eps;
    return points.filter((p) => p.n >= nThresh).every((p) => Math.abs(p.val - targetL) < eps);
  }, [seq.limit, cauchyMode, tailMaxSpread, points, nThresh, targetL, eps]);

  const sx = (n: number) => PAD.l + ((n - 1) / (N_MAX - 1)) * (W - PAD.l - PAD.r);
  const sy = (y: number) =>
    PAD.t + (1 - (y - seq.yMin) / (seq.yMax - seq.yMin)) * (H - PAD.t - PAD.b);

  const seqLabel = (s: SeqDef) =>
    s.id === 'oscillating'
      ? t.vlEpsNSeqOscillating || s.label
      : s.id === 'harmonic'
      ? t.vlEpsNSeqHarmonic || s.label
      : s.label;

  const handleCheckChallenge = () => {
    const key = `eps_n:ch${challengeIdx + 1}`;
    if (challengeIdx === 0) {
      // a_n = (2n+1)/(n+3) -> |a_n - 2| = 5/(n+3) < 0.25 <=> n+3 > 20 <=> n >= 18
      const ok = !cauchyMode && seqId === 'rational' && Math.abs(eps - 0.25) < 0.01 && nThresh === 18;
      if (ok) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: t.vlEpsNCh1Ok || 'Exact! |aₙ − 2| = 5/(n+3) < 0.25 ⇔ n ≥ 18.'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlEpsNCh1Fail ||
            'Set sequence to (2n+1)/(n+3), ε = 0.25, and find the smallest N keeping all tails green.'
        });
      }
    } else if (challengeIdx === 1) {
      const ok = seqId === 'oscillating' && eps > 0 && eps <= 1;
      if (ok) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg:
            t.vlEpsNCh2Ok ||
            'Correct! Any 0 < ε < 1 breaks convergence of (-1)ⁿ around L = 0 for every N.'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlEpsNCh2Fail ||
            'Pick aₙ = (-1)ⁿ and choose ε < 1 so points always escape the tube around 0.'
        });
      }
    } else {
      // Cauchy: a_n = (-1)^n / n, eps = 0.2 -> max |a_m - a_n| for m,n >= N is 1/N + 1/(N+1) < 0.2 <=> N >= 10
      const ok = seqId === 'alternating' && cauchyMode && Math.abs(eps - 0.2) < 0.01 && nThresh >= 10 && nThresh <= 12;
      if (ok) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg:
            t.vlEpsNCh3Ok ||
            'Verified! For Cauchy spread |aₙ − aₘ| < 0.2 on (-1)ⁿ/n, you need N ≥ 10 (twice as strict as |aₙ| < 0.2!).'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlEpsNCh3Fail ||
            'Switch to (-1)ⁿ/n, enable Cauchy Mode, set ε = 0.2, and drag N to the smallest valid threshold (10..12).'
        });
      }
    }
  };

  const challengePrompts = [
    t.vlEpsNCh1Prompt || 'Ch. 1: On (2n+1)/(n+3) with ε = 0.25, find the exact minimal N.',
    t.vlEpsNCh2Prompt || 'Ch. 2: On (-1)ⁿ, pick an ε that breaks convergence to L = 0 for every N.',
    t.vlEpsNCh3Prompt || 'Ch. 3: On (-1)ⁿ/n in Cauchy Mode with ε = 0.2, find minimal N keeping spread < ε.'
  ];

  return (
    <div className="space-y-3">
      {/* Sequence presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SEQUENCES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setSeqId(s.id);
              setFeedback(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
              seqId === s.id
                ? 'bg-axiom/15 text-axiom border-axiom/45 font-semibold'
                : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
            }`}
          >
            {seqLabel(s)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setCauchyMode((c) => !c);
            setFeedback(null);
          }}
          className={`ml-auto px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
            cauchyMode
              ? 'bg-brand/15 text-brand-text border-brand/45'
              : 'bg-subtle text-ink-muted border-line-subtle'
          }`}
        >
          {cauchyMode
            ? t.vlEpsNCauchyOn || 'Cauchy |aₘ − aₙ| ON'
            : t.vlEpsNLimitMode || 'Limit |aₙ − L| Mode'}
        </button>
      </div>

      {/* Plot SVG */}
      <div className="rounded-xl bg-subtle/60 border border-line-subtle p-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full max-w-[560px] mx-auto block"
          role="img"
          aria-label={`Sequence plot for ${seq.label}, epsilon ${eps.toFixed(2)}, threshold N=${nThresh}`}
        >
          {/* ε-tube band (shown when limit exists or test target lies within plot range) */}
          {!cauchyMode && (seq.limit !== null || (targetL >= seq.yMin && targetL <= seq.yMax)) && (
            <rect
              x={PAD.l}
              y={Math.max(PAD.t, sy(targetL + eps))}
              width={W - PAD.l - PAD.r}
              height={Math.max(
                0,
                Math.min(H - PAD.b, sy(targetL - eps)) - Math.max(PAD.t, sy(targetL + eps))
              )}
              fill="rgb(var(--accent-success))"
              opacity={0.14}
            />
          )}
          {/* Limit line (only for convergent sequences with a finite limit) */}
          {!cauchyMode && seq.limit !== null && (
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={sy(targetL)}
              y2={sy(targetL)}
              stroke="rgb(var(--accent-success))"
              strokeDasharray="4 4"
              strokeWidth={1.2}
            />
          )}
          {/* Threshold N vertical line */}
          <line
            x1={sx(nThresh)}
            x2={sx(nThresh)}
            y1={PAD.t}
            y2={H - PAD.b}
            stroke="rgb(var(--accent-brand))"
            strokeWidth={1.8}
          />
          <text
            x={sx(nThresh)}
            y={PAD.t + 11}
            textAnchor="middle"
            fontSize={10}
            fill="rgb(var(--accent-brand))"
            fontWeight="bold"
          >
            N={nThresh}
          </text>
          {/* Axes */}
          <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="currentColor" opacity={0.25} />
          <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" opacity={0.25} />
          <text x={PAD.l - 6} y={sy(seq.yMax) + 4} textAnchor="end" fontSize={9} fill="currentColor" opacity={0.6}>
            {seq.yMax.toFixed(1)}
          </text>
          <text x={PAD.l - 6} y={sy(seq.yMin)} textAnchor="end" fontSize={9} fill="currentColor" opacity={0.6}>
            {seq.yMin.toFixed(1)}
          </text>
          <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize={9} fill="currentColor" opacity={0.6}>
            n (1..{N_MAX})
          </text>
          {/* Points */}
          {points.map((p) => {
            const clampedY = Math.max(seq.yMin, Math.min(seq.yMax, p.val));
            const inTail = p.n >= nThresh;
            const color = !inTail
              ? 'rgb(var(--text-muted))'
              : cauchyMode
              ? tailMaxSpread < eps
                ? 'rgb(var(--accent-success))'
                : 'rgb(var(--accent-danger))'
              : p.ok
              ? 'rgb(var(--accent-success))'
              : 'rgb(var(--accent-danger))';
            return (
              <circle
                key={p.n}
                cx={sx(p.n)}
                cy={sy(clampedY)}
                r={inTail ? 4 : 2.8}
                fill={color}
              />
            );
          })}
        </svg>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <div className="flex justify-between">
            <span className="text-ink-secondary">{t.vlEpsNEpsLabel || 'ε (tube radius)'}</span>
            <span className="font-mono font-bold text-ink">{eps.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1.2}
            step={0.05}
            value={eps}
            onChange={(e) => {
              setEps(Number(e.target.value));
              setFeedback(null);
            }}
            className="w-full accent-emerald-500"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between">
            <span className="text-ink-secondary">{t.vlEpsNThreshLabel || 'Threshold N'}</span>
            <span className="font-mono font-bold text-ink">{nThresh}</span>
          </div>
          <input
            type="range"
            min={1}
            max={N_MAX}
            step={1}
            value={nThresh}
            onChange={(e) => {
              setNThresh(Number(e.target.value));
              setFeedback(null);
            }}
            className="w-full accent-amber-500"
          />
        </label>
      </div>

      {/* Status readout */}
      <div
        className={`text-xs px-3 py-1.5 rounded-lg border font-mono ${
          tailInsideTube
            ? 'bg-success/10 border-success/35 text-success'
            : 'bg-danger/10 border-danger/35 text-danger'
        }`}
      >
        {cauchyMode
          ? `max_{m,n≥${nThresh}} |aₘ − aₙ| = ${tailMaxSpread.toFixed(3)} ${tailInsideTube ? '<' : '≥'} ε (${eps.toFixed(2)})`
          : tailInsideTube
          ? (t.vlEpsNStatusInside || '✓ All visible terms n ≥ {N} lie inside (L−ε; L+ε)').replace(
              '{N}',
              String(nThresh)
            )
          : (t.vlEpsNStatusOutside || '✗ At least one term n ≥ {N} escapes the ε-tube!').replace(
              '{N}',
              String(nThresh)
            )}
      </div>

      {/* Graded Micro-Challenges */}
      <div className="pt-2 border-t border-line-subtle space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {([0, 1, 2] as const).map((i) => {
            const done = completedChallenges.has(`eps_n:ch${i + 1}`);
            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setChallengeIdx(i);
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  challengeIdx === i
                    ? 'bg-elevated text-ink border-line-strong'
                    : 'bg-subtle text-ink-muted border-line-subtle'
                }`}
              >
                {done && <CheckCircle2 className="w-3 h-3 text-success" />}
                <span>#{i + 1}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleCheckChallenge}
            className="ml-auto px-3 py-1 rounded-lg bg-brand text-ink-inverse text-[11px] font-semibold hover:opacity-95 transition"
          >
            {t.visualCheckBtn || 'Verify Challenge'}
          </button>
        </div>
        <p className="text-xs text-ink-secondary">{challengePrompts[challengeIdx]}</p>
        {feedback && (
          <div
            className={`text-xs px-3 py-1.5 rounded-lg border ${
              feedback.ok
                ? 'bg-success/10 border-success/35 text-success'
                : 'bg-danger/10 border-danger/35 text-danger'
            }`}
          >
            {feedback.msg}
          </div>
        )}
      </div>
    </div>
  );
}
