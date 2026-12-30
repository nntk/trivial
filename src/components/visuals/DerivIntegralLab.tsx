import { useId, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { playDiscovery, playFizzle } from '../../utils/sfx';
import type { UiTextMap } from '../../i18n';

const W = 320;
const H = 190;
const PAD = 24;

type LabTab = 'deriv' | 'riemann';
type FuncId = 'sq' | 'sin' | 'cubic';

function evalFn(fn: FuncId, x: number): number {
  if (fn === 'sq') return x * x;
  if (fn === 'sin') return Math.sin(x);
  return x * x * x - x;
}

function evalDeriv(fn: FuncId, x: number): number {
  if (fn === 'sq') return 2 * x;
  if (fn === 'sin') return Math.cos(x);
  return 3 * x * x - 1;
}

function exactIntegralSq(a: number, b: number): number {
  return (b * b * b - a * a * a) / 3;
}

function exactIntegralSin(a: number, b: number): number {
  return Math.cos(a) - Math.cos(b);
}

export interface DerivIntegralLabProps {
  completedChallenges: Set<string>;
  t: UiTextMap;
  onCompleteChallenge: (challengeKey: string, xpReward?: number) => void;
}

export function DerivIntegralLab({
  completedChallenges,
  t,
  onCompleteChallenge
}: DerivIntegralLabProps) {
  const clipId = useId();
  const [tab, setTab] = useState<LabTab>('deriv');
  const [fnId, setFnId] = useState<FuncId>('sq');
  const [x0, setX0] = useState<number>(0.4);
  const [h, setH] = useState<number>(0.6);
  const [partitions, setPartitions] = useState<number>(6);
  const [challengeIdx, setChallengeIdx] = useState<0 | 1 | 2>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const derivBounds = useMemo(() => {
    if (fnId === 'sq') return { xMin: -0.5, xMax: 2.5, yMin: -0.5, yMax: 6.5 };
    if (fnId === 'sin') return { xMin: -0.5, xMax: 3.5, yMin: -1.3, yMax: 1.3 };
    return { xMin: -1.5, xMax: 2.0, yMin: -2.0, yMax: 6.5 };
  }, [fnId]);
  const x0Min = Number((derivBounds.xMin + 0.2).toFixed(2));
  const x0Max = Number((derivBounds.xMax - 0.2).toFixed(2));

  const riemannDomain = useMemo(() => {
    if (fnId === 'sin') {
      return { a: 0, b: Math.PI, yMin: 0, yMax: 1.2, exact: exactIntegralSin(0, Math.PI) };
    }
    return { a: 0, b: 2, yMin: 0, yMax: 4.4, exact: exactIntegralSq(0, 2) };
  }, [fnId]);

  const mapX = (x: number, xMin: number, xMax: number) =>
    PAD + ((x - xMin) / (xMax - xMin)) * (W - 2 * PAD);
  const mapY = (y: number, yMin: number, yMax: number) =>
    H - PAD - ((y - yMin) / (yMax - yMin)) * (H - 2 * PAD);

  const fx0 = evalFn(fnId, x0);
  const fxh = evalFn(fnId, x0 + h);
  const secSlope = h !== 0 ? (fxh - fx0) / h : evalDeriv(fnId, x0);
  const tanSlope = evalDeriv(fnId, x0);
  const slopeErr = Math.abs(secSlope - tanSlope);

  const curvePath = useMemo(() => {
    const xMin = tab === 'deriv' ? derivBounds.xMin : riemannDomain.a;
    const xMax = tab === 'deriv' ? derivBounds.xMax : riemannDomain.b;
    const yMin = tab === 'deriv' ? derivBounds.yMin : riemannDomain.yMin;
    const yMax = tab === 'deriv' ? derivBounds.yMax : riemannDomain.yMax;
    const steps = 80;
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      const y = tab === 'riemann' && fnId === 'cubic' ? evalFn('sq', x) : evalFn(fnId, x);
      const clampedY = Math.max(yMin - 0.5, Math.min(yMax + 0.5, y));
      pts.push(`${i === 0 ? 'M' : 'L'}${mapX(x, xMin, xMax).toFixed(1)},${mapY(clampedY, yMin, yMax).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [tab, fnId, derivBounds, riemannDomain]);

  const darboux = useMemo(() => {
    const effFn: FuncId = fnId === 'sin' ? 'sin' : 'sq';
    const { a, b } = riemannDomain;
    const dx = (b - a) / partitions;
    let lower = 0;
    let upper = 0;
    const rects: Array<{ x1: number; x2: number; lo: number; hi: number }> = [];
    for (let k = 0; k < partitions; k++) {
      const left = a + k * dx;
      const right = left + dx;
      let lo = Infinity;
      let hi = -Infinity;
      // Dense sampling inside each subinterval accurately captures extrema for x^2 and sin(x)
      for (let s = 0; s <= 12; s++) {
        const xv = left + (s / 12) * dx;
        const yv = evalFn(effFn, xv);
        if (yv < lo) lo = yv;
        if (yv > hi) hi = yv;
      }
      lower += lo * dx;
      upper += hi * dx;
      rects.push({ x1: left, x2: right, lo, hi });
    }
    return { lower, upper, gap: upper - lower, rects };
  }, [fnId, riemannDomain, partitions]);

  const handleCheckChallenge = () => {
    const key = `deriv_integral:ch${challengeIdx + 1}`;
    if (challengeIdx === 0) {
      if (tab === 'deriv' && fnId === 'sq' && Math.abs(x0 - 1.0) <= 0.05 && Math.abs(h) <= 0.05 && slopeErr <= 0.051) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: (t.vlDerivCh1Ok || "Exact! With h = {h}, |m_sec − f'(1)| = {err} ≤ 0.05.")
            .replace('{h}', h.toFixed(2))
            .replace('{err}', slopeErr.toFixed(3))
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg: t.vlDerivCh1Fail || 'Use the Secant→Tangent tab with f(x)=x², set x₀ = 1.0, and shrink h ≤ 0.05.'
        });
      }
    } else if (challengeIdx === 1) {
      if (tab === 'riemann' && fnId !== 'sin' && darboux.gap <= 0.501) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: (t.vlDerivCh2Ok || 'Verified! At n = {n}, U(f,Pₙ) − L(f,Pₙ) = {gap} ≤ 0.50 (exact 8/n).')
            .replace('{n}', String(partitions))
            .replace('{gap}', darboux.gap.toFixed(3))
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg: t.vlDerivCh2Fail || 'Switch to Riemann Sums with f(x)=x² on [0; 2] and raise n until U − L ≤ 0.50 (n ≥ 16).'
        });
      }
    } else {
      if (tab === 'deriv' && fnId === 'sq' && Math.abs(tanSlope - 2.0) <= 0.06) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: (t.vlDerivCh3Ok || "MVT point found! f'({x0}) = {slope} equals the secant slope (4−0)/(2−0) = 2.")
            .replace('{x0}', x0.toFixed(2))
            .replace('{slope}', tanSlope.toFixed(2))
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg: t.vlDerivCh3Fail || "On Secant→Tangent with f(x)=x², move x₀ so the tangent slope f'(x₀) equals the mean slope 2 on [0; 2]."
        });
      }
    }
  };

  const prompts = [
    t.vlDerivCh1Prompt || "Ch. 1: On f(x) = x² at x₀ = 1, shrink h until |m_sec − f'(1)| ≤ 0.05.",
    t.vlDerivCh2Prompt || 'Ch. 2: On Riemann Sums for f(x) = x² over [0; 2], refine n until U(f,Pₙ) − L(f,Pₙ) ≤ 0.50.',
    t.vlDerivCh3Prompt || "Ch. 3 (MVT): Find c ∈ (0; 2) for f(x) = x² where f'(c) = (f(2) − f(0)) / (2 − 0) = 2."
  ];

  // Line endpoints for tangent & secant in deriv view
  const dxLine = 0.85;
  const xL = x0 - dxLine;
  const xR = x0 + dxLine;
  const tanY1 = fx0 + tanSlope * (xL - x0);
  const tanY2 = fx0 + tanSlope * (xR - x0);
  const secY1 = fx0 + secSlope * (xL - x0);
  const secY2 = fx0 + secSlope * (xR - x0);

  return (
    <div className="space-y-3">
      {/* Mode tabs + Function selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-subtle border border-line-subtle p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => { setTab('deriv'); setFeedback(null); }}
            className={`px-2.5 py-1 rounded-md transition ${tab === 'deriv' ? 'bg-elevated text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}
          >
            {t.vlDerivTabSecant || 'Secant → Tangent'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('riemann');
              if (fnId === 'cubic') setFnId('sq');
              setFeedback(null);
            }}
            className={`px-2.5 py-1 rounded-md transition ${tab === 'riemann' ? 'bg-elevated text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}
          >
            {t.vlDerivTabRiemann || 'Riemann Sums'}
          </button>
        </div>

        <div className="flex gap-1.5 text-[11px]">
          {([
            { id: 'sq', label: 'x²' },
            { id: 'sin', label: 'sin(x)' },
            ...(tab === 'deriv' ? [{ id: 'cubic', label: 'x³ − x' }] : [])
          ] as Array<{ id: FuncId; label: string }>).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFnId(f.id);
                const nextBounds =
                  f.id === 'sq'
                    ? { xMin: -0.3, xMax: 2.3 }
                    : f.id === 'sin'
                    ? { xMin: -0.3, xMax: 3.3 }
                    : { xMin: -1.3, xMax: 1.8 };
                setX0((prev) => Math.max(nextBounds.xMin, Math.min(nextBounds.xMax, prev)));
                setFeedback(null);
              }}
              className={`px-2 py-1 rounded-md border font-mono transition ${
                fnId === f.id
                  ? 'bg-axiom/15 text-axiom border-axiom/40 font-bold'
                  : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pure SVG Plot */}
      <div className="rounded-xl bg-subtle/60 border border-line-subtle p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full max-w-[420px] h-auto mx-auto block"
          role="img"
          aria-label={
            tab === 'deriv'
              ? `Secant and tangent plot at x0=${x0.toFixed(2)}, step h=${h.toFixed(2)}`
              : `Darboux lower and upper Riemann sums with n=${partitions} partitions`
          }
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} />
            </clipPath>
          </defs>
          {/* Axes */}
          {(() => {
            const b = tab === 'deriv' ? derivBounds : { xMin: riemannDomain.a, xMax: riemannDomain.b, yMin: riemannDomain.yMin, yMax: riemannDomain.yMax };
            const y0 = mapY(0, b.yMin, b.yMax);
            const xAxis0 = mapX(0, b.xMin, b.xMax);
            return (
              <>
                {y0 >= PAD && y0 <= H - PAD && (
                  <line x1={PAD} x2={W - PAD} y1={y0} y2={y0} stroke="currentColor" opacity={0.25} />
                )}
                {xAxis0 >= PAD && xAxis0 <= W - PAD && (
                  <line x1={xAxis0} x2={xAxis0} y1={PAD} y2={H - PAD} stroke="currentColor" opacity={0.25} />
                )}
              </>
            );
          })()}

          <g clipPath={`url(#${clipId})`}>
            {/* Riemann upper & lower rectangles */}
            {tab === 'riemann' && darboux.rects.map((r, i) => {
              const rx1 = mapX(r.x1, riemannDomain.a, riemannDomain.b);
              const rx2 = mapX(r.x2, riemannDomain.a, riemannDomain.b);
              const rw = Math.max(0.5, rx2 - rx1);
              const yBase = mapY(0, riemannDomain.yMin, riemannDomain.yMax);
              const yHi = mapY(r.hi, riemannDomain.yMin, riemannDomain.yMax);
              const yLo = mapY(r.lo, riemannDomain.yMin, riemannDomain.yMax);
              return (
                <g key={i}>
                  <rect x={rx1} y={yHi} width={rw} height={Math.max(0, yBase - yHi)} fill="rgb(var(--accent-danger))" fillOpacity={0.18} stroke="rgb(var(--accent-danger))" strokeOpacity={0.5} strokeWidth={0.7} />
                  <rect x={rx1} y={yLo} width={rw} height={Math.max(0, yBase - yLo)} fill="rgb(var(--accent-success))" fillOpacity={0.24} stroke="rgb(var(--accent-success))" strokeOpacity={0.65} strokeWidth={0.7} />
                </g>
              );
            })}

            {/* Curve */}
            <path d={curvePath} fill="none" stroke="rgb(var(--accent-axiom))" strokeWidth={2.2} />

            {/* Secant & Tangent lines */}
            {tab === 'deriv' && (
              <>
                <line
                  x1={mapX(xL, derivBounds.xMin, derivBounds.xMax)}
                  y1={mapY(tanY1, derivBounds.yMin, derivBounds.yMax)}
                  x2={mapX(xR, derivBounds.xMin, derivBounds.xMax)}
                  y2={mapY(tanY2, derivBounds.yMin, derivBounds.yMax)}
                  stroke="rgb(var(--accent-success))"
                  strokeWidth={2}
                />
                <line
                  x1={mapX(xL, derivBounds.xMin, derivBounds.xMax)}
                  y1={mapY(secY1, derivBounds.yMin, derivBounds.yMax)}
                  x2={mapX(xR, derivBounds.xMin, derivBounds.xMax)}
                  y2={mapY(secY2, derivBounds.yMin, derivBounds.yMax)}
                  stroke="rgb(var(--accent-brand))"
                  strokeDasharray="4 3"
                  strokeWidth={2}
                />
                <circle cx={mapX(x0, derivBounds.xMin, derivBounds.xMax)} cy={mapY(fx0, derivBounds.yMin, derivBounds.yMax)} r={4} fill="rgb(var(--accent-success))" />
                <circle cx={mapX(x0 + h, derivBounds.xMin, derivBounds.xMax)} cy={mapY(fxh, derivBounds.yMin, derivBounds.yMax)} r={3.5} fill="rgb(var(--accent-brand))" />
              </>
            )}
          </g>
        </svg>
      </div>

      {/* Controls & Readout */}
      {tab === 'deriv' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-0.5">
            <div className="flex justify-between">
              <span className="text-ink-secondary">{t.vlDerivBasePoint || 'Base point x₀'}</span>
              <span className="font-mono font-bold">{x0.toFixed(2)}</span>
            </div>
            <input type="range" min={x0Min} max={x0Max} step={0.05} value={x0} onChange={(e) => { setX0(Number(e.target.value)); setFeedback(null); }} className="w-full accent-emerald-500" />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between">
              <span className="text-ink-secondary">{t.vlDerivStepH || 'Step h'}</span>
              <span className="font-mono font-bold">{h.toFixed(2)}</span>
            </div>
            <input type="range" min={0.01} max={1.0} step={0.01} value={h} onChange={(e) => { setH(Number(e.target.value)); setFeedback(null); }} className="w-full accent-amber-500" />
          </label>
          <div className="sm:col-span-2 rounded-lg bg-subtle border border-line-subtle p-2.5 font-mono text-[11px] flex flex-wrap gap-x-4 gap-y-1 text-ink-secondary">
            <span>f&apos;(x₀) = <strong className="text-success">{tanSlope.toFixed(3)}</strong></span>
            <span>m_sec = <strong className="text-brand-text">{secSlope.toFixed(3)}</strong></span>
            <span>|m_sec − f&apos;(x₀)| = <strong>{slopeErr.toFixed(3)}</strong></span>
          </div>
        </div>
      ) : (
        <div className="space-y-2 text-xs">
          <label className="space-y-0.5 block">
            <div className="flex justify-between">
              <span className="text-ink-secondary">{t.vlDerivPartitions || 'Equidistant partitions n'}</span>
              <span className="font-mono font-bold">{partitions}</span>
            </div>
            <input type="range" min={2} max={32} step={1} value={partitions} onChange={(e) => { setPartitions(Number(e.target.value)); setFeedback(null); }} className="w-full accent-sky-500" />
          </label>
          <div className="rounded-lg bg-subtle border border-line-subtle p-2.5 font-mono text-[11px] flex flex-wrap gap-x-4 gap-y-1 text-ink-secondary">
            <span>L(f,Pₙ) = <strong className="text-success">{darboux.lower.toFixed(3)}</strong></span>
            <span>U(f,Pₙ) = <strong className="text-danger">{darboux.upper.toFixed(3)}</strong></span>
            <span>∫f = <strong>{riemannDomain.exact.toFixed(3)}</strong></span>
            <span>U − L = <strong>{darboux.gap.toFixed(3)}</strong></span>
          </div>
        </div>
      )}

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
              {completedChallenges.has(`deriv_integral:ch${i + 1}`) && <CheckCircle2 className="w-3 h-3 text-success" />}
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
