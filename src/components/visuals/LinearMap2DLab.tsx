import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { playDiscovery, playFizzle } from '../../utils/sfx';
import type { UiTextMap } from '../../i18n';

const SIZE = 260;
const CX = SIZE / 2;
const CY = SIZE / 2;
const SCALE = 42;

const PRESETS: Array<{ labelKey: keyof UiTextMap; fallback: string; a: number; b: number; c: number; d: number }> = [
  { labelKey: 'vlLinMapPresetDiag', fallback: 'Diagonalizable', a: 2, b: 1, c: 1, d: 2 },
  { labelKey: 'vlLinMapPresetProj', fallback: 'Projection', a: 0.5, b: 0.5, c: 0.5, d: 0.5 },
  { labelKey: 'vlLinMapPresetOrtho', fallback: 'Gram-Schmidt Orth. Proj.', a: 0.8, b: 0.4, c: 0.4, d: 0.2 },
  { labelKey: 'vlLinMapPresetShear', fallback: 'Jordan Shear', a: 1, b: 1, c: 0, d: 1 },
  { labelKey: 'vlLinMapPresetRot', fallback: 'Rotation 90°', a: 0, b: -1, c: 1, d: 0 }
];

export interface LinearMap2DLabProps {
  completedChallenges: Set<string>;
  t: UiTextMap;
  onCompleteChallenge: (challengeKey: string, xpReward?: number) => void;
}

export function LinearMap2DLab({
  completedChallenges,
  t,
  onCompleteChallenge
}: LinearMap2DLabProps) {
  const [a, setA] = useState(2);
  const [b, setB] = useState(1);
  const [c, setC] = useState(1);
  const [d, setD] = useState(2);
  const [angleDeg, setAngleDeg] = useState(20);
  const [challengeIdx, setChallengeIdx] = useState<0 | 1 | 2>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const det = a * d - b * c;
  const rad = (angleDeg * Math.PI) / 180;
  const vx = Math.cos(rad);
  const vy = Math.sin(rad);
  const avx = a * vx + b * vy;
  const avy = c * vx + d * vy;
  const avLen = Math.hypot(avx, avy);
  const cross = Math.abs(vx * avy - vy * avx);
  const isEigenAligned = avLen < 1e-4 || cross / avLen < 0.04;
  const approxLambda = vx * avx + vy * avy;
  const orthoRx = vx - avx;
  const orthoRy = vy - avy;
  const orthoDot = avx * orthoRx + avy * orthoRy;
  const isOrthoProj = Math.abs(det) < 1e-4 && Math.abs(a * a + b * c - a) < 0.05 && Math.abs(b - c) < 0.05 && Math.abs(b * c + d * d - d) < 0.05 && Math.abs(a + d - 1) < 0.05;

  const mapPt = (x: number, y: number): [number, number] => [
    CX + (a * x + b * y) * SCALE,
    CY - (c * x + d * y) * SCALE
  ];
  const worldPt = (x: number, y: number): [number, number] => [CX + x * SCALE, CY - y * SCALE];

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let k = -2; k <= 2; k++) {
      const p1 = mapPt(k, -2);
      const p2 = mapPt(k, 2);
      lines.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] });
      const q1 = mapPt(-2, k);
      const q2 = mapPt(2, k);
      lines.push({ x1: q1[0], y1: q1[1], x2: q2[0], y2: q2[1] });
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, c, d]);

  const rank = Math.abs(det) > 1e-4 ? 2 : a !== 0 || b !== 0 || c !== 0 || d !== 0 ? 1 : 0;
  const nullity = 2 - rank;

  const handleCheckChallenge = () => {
    const key = `linmap_2d:ch${challengeIdx + 1}`;
    if (challengeIdx === 0) {
      const matNorm = Math.hypot(a, b, c, d);
      if (rank === 1 && matNorm > 1e-6 && avLen / matNorm < 0.05) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: t.vlLinMapCh1Ok || 'Exact! rk(A) = 1, dim(ker A) = 1, and v ∈ ker(A) satisfies Av = 0.'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg: t.vlLinMapCh1Fail || 'Set det(A) = 0 (e.g., Projection preset) and rotate probe v until Av ≈ 0.'
        });
      }
    } else if (challengeIdx === 1) {
      const isDiagPreset =
        Math.abs(a - 2) < 0.05 &&
        Math.abs(b - 1) < 0.05 &&
        Math.abs(c - 1) < 0.05 &&
        Math.abs(d - 2) < 0.05;
      if (isDiagPreset && isEigenAligned) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: (t.vlLinMapCh2Ok || 'Eigenvector found! Av ≈ {lambda}·v (λ = 3 at 45° or λ = 1 at 135°).').replace(
            '{lambda}',
            approxLambda.toFixed(2)
          )
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg: t.vlLinMapCh2Fail || 'Load the Diagonalizable preset [[2,1],[1,2]] and rotate v until Av aligns with v.'
        });
      }
    } else {
      const isShear = Math.abs(a - 1) < 0.05 && Math.abs(b - 1) < 0.05 && Math.abs(c) < 0.05 && Math.abs(d - 1) < 0.05;
      if (isShear && isEigenAligned && avLen > 0.5) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg:
            t.vlLinMapCh3Ok ||
            'Verified! On the Jordan shear, only span(e₁) is invariant — dim(E₁) = 1 < 2, so it is not diagonalizable.'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlLinMapCh3Fail ||
            'Load the Jordan Shear preset [[1,1],[0,1]] and locate its unique eigendirection (0° / 180°).'
        });
      }
    }
  };

  const prompts = [
    t.vlLinMapCh1Prompt || 'Ch. 1: Make det(A) = 0 (rk(A) = 1) and rotate probe v into ker(A) so Av = 0.',
    t.vlLinMapCh2Prompt || 'Ch. 2: On Diagonalizable [[2,1],[1,2]], rotate probe v to align Av = λv.',
    t.vlLinMapCh3Prompt || 'Ch. 3: On Jordan Shear [[1,1],[0,1]], find the unique invariant eigendirection.'
  ];

  const clampRayEndpoint = (px: number, py: number, margin = 7): [number, number] => {
    const dx = px - CX;
    const dy = py - CY;
    const maxR = CX - margin;
    const maxAxis = Math.max(Math.abs(dx), Math.abs(dy));
    if (maxAxis <= maxR || maxAxis === 0) return [px, py];
    const scale = maxR / maxAxis;
    return [CX + dx * scale, CY + dy * scale];
  };

  const [e1x, e1y] = clampRayEndpoint(...mapPt(1, 0));
  const [e2x, e2y] = clampRayEndpoint(...mapPt(0, 1));
  const [pvx, pvy] = worldPt(vx, vy);
  const [pavx, pavy] = clampRayEndpoint(...worldPt(avx, avy));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.labelKey}
            type="button"
            onClick={() => {
              setA(p.a);
              setB(p.b);
              setC(p.c);
              setD(p.d);
              setFeedback(null);
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink transition"
          >
            {t[p.labelKey] || p.fallback}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[260px_1fr] gap-4 items-center">
        <div className="rounded-xl bg-subtle/60 border border-line-subtle p-1.5 mx-auto">
          <svg
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="w-[248px] h-[248px] block"
            role="img"
            aria-label={`2D linear map visualization for matrix [[${a.toFixed(1)}, ${b.toFixed(1)}], [${c.toFixed(1)}, ${d.toFixed(1)}]], det ${det.toFixed(2)}, rk ${rank}`}
          >
            {/* Transformed grid */}
            {gridLines.map((ln, idx) => (
              <line key={idx} {...ln} stroke="rgb(var(--accent-axiom))" opacity={0.28} strokeWidth={1} />
            ))}
            {/* Axes */}
            <line x1={0} x2={SIZE} y1={CY} y2={CY} stroke="currentColor" opacity={0.2} />
            <line x1={CX} x2={CX} y1={0} y2={SIZE} stroke="currentColor" opacity={0.2} />
            {/* Basis images */}
            <line x1={CX} y1={CY} x2={e1x} y2={e1y} stroke="rgb(var(--accent-success))" strokeWidth={2.2} />
            <line x1={CX} y1={CY} x2={e2x} y2={e2y} stroke="rgb(var(--accent-danger))" strokeWidth={2.2} />
            {/* Probe vector v and image Av */}
            <line x1={CX} y1={CY} x2={pvx} y2={pvy} stroke="rgb(var(--accent-brand))" strokeWidth={2.6} />
            <circle cx={pvx} cy={pvy} r={4} fill="rgb(var(--accent-brand))" />
            <line x1={CX} y1={CY} x2={pavx} y2={pavy} stroke={isEigenAligned ? 'rgb(var(--accent-success))' : 'currentColor'} strokeDasharray={isEigenAligned ? undefined : '4 3'} strokeWidth={2.4} opacity={0.9} />
            <circle cx={pavx} cy={pavy} r={3.5} fill={isEigenAligned ? 'rgb(var(--accent-success))' : 'currentColor'} />
          </svg>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2 font-mono">
            {[
              { label: 'a', val: a, set: setA },
              { label: 'b', val: b, set: setB },
              { label: 'c', val: c, set: setC },
              { label: 'd', val: d, set: setD }
            ].map((item) => (
              <label key={item.label} className="space-y-0.5">
                <div className="flex justify-between">
                  <span>{item.label}</span>
                  <span className="font-bold">{item.val.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={item.val}
                  onChange={(e) => {
                    item.set(Number(e.target.value));
                    setFeedback(null);
                  }}
                  className="w-full accent-sky-500"
                />
              </label>
            ))}
          </div>

          <label className="space-y-0.5 block">
            <div className="flex justify-between">
              <span className="text-ink-secondary">{t.vlLinMapProbeAngle || 'Probe angle v (amber)'}</span>
              <span className="font-mono font-bold">{angleDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={angleDeg}
              onChange={(e) => {
                setAngleDeg(Number(e.target.value));
                setFeedback(null);
              }}
              className="w-full accent-amber-500"
            />
          </label>

          <div className="rounded-lg bg-subtle border border-line-subtle p-2.5 font-mono text-[11px] space-y-0.5 text-ink-secondary">
            <div>det(A) = {det.toFixed(2)} · rk(A) = {rank} · dim(ker A) = {nullity}</div>
            <div>
              ||Av|| = {avLen.toFixed(2)}{' '}
              {isEigenAligned
                ? (t.vlLinMapEigenAligned || '· ✓ Eigen-aligned (λ ≈ {lambda})').replace(
                    '{lambda}',
                    approxLambda.toFixed(2)
                  )
                : ''}
            </div>
            {isOrthoProj && (
              <div className="text-axiom">
                Gram-Schmidt: v − Av = ({orthoRx.toFixed(2)}, {orthoRy.toFixed(2)}) · ⟨Av, v−Av⟩ = {orthoDot.toFixed(2)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Challenges */}
      <div className="pt-2 border-t border-line-subtle space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {([0, 1, 2] as const).map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => { setChallengeIdx(i); setFeedback(null); }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                challengeIdx === i ? 'bg-elevated text-ink border-line-strong' : 'bg-subtle text-ink-muted border-line-subtle'
              }`}
            >
              {completedChallenges.has(`linmap_2d:ch${i + 1}`) && <CheckCircle2 className="w-3 h-3 text-success" />}
              <span>#{i + 1}</span>
            </button>
          ))}
          <button type="button" onClick={handleCheckChallenge} className="ml-auto px-3 py-1 rounded-lg bg-brand text-ink-inverse text-[11px] font-semibold">
            {t.visualCheckBtn || 'Verify Challenge'}
          </button>
        </div>
        <p className="text-xs text-ink-secondary">{prompts[challengeIdx]}</p>
        {feedback && (
          <div className={`text-xs px-3 py-1.5 rounded-lg border ${feedback.ok ? 'bg-success/10 border-success/35 text-success' : 'bg-danger/10 border-danger/35 text-danger'}`}>
            {feedback.msg}
          </div>
        )}
      </div>
    </div>
  );
}
