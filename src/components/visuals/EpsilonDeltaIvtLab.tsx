import { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { playDiscovery, playFizzle } from '../../utils/sfx';
import type { UiTextMap } from '../../i18n';

type FnId = 'sq' | 'inv';

const W = 560;
const H = 220;
const PAD = { l: 42, r: 16, t: 16, b: 28 };

export interface EpsilonDeltaIvtLabProps {
  completedChallenges: Set<string>;
  t: UiTextMap;
  onCompleteChallenge: (challengeKey: string, xpReward?: number) => void;
}

export function EpsilonDeltaIvtLab({
  completedChallenges,
  t,
  onCompleteChallenge
}: EpsilonDeltaIvtLabProps) {
  const [tab, setTab] = useState<'eps_delta' | 'ivt'>('eps_delta');
  const [fnId, setFnId] = useState<FnId>('sq');
  const [x0, setX0] = useState<number>(1.0);
  const [eps, setEps] = useState<number>(0.5);
  const [delta, setDelta] = useState<number>(0.2);

  // IVT bisection state for f(x) = x^3 - x - 1 on [1; 2]
  const [ivtA, setIvtA] = useState<number>(1);
  const [ivtB, setIvtB] = useState<number>(2);
  const [ivtSteps, setIvtSteps] = useState<number>(0);

  const [challengeIdx, setChallengeIdx] = useState<0 | 1 | 2>(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const f = (x: number) => (fnId === 'sq' ? x * x : 1 / Math.max(0.15, x));
  const xMin = fnId === 'sq' ? 0 : 0.15;
  const xMax = fnId === 'sq' ? 2.6 : 2.0;
  const yMin = 0;
  const yMax = fnId === 'sq' ? 7 : 6.8;

  const y0 = f(x0);
  const boxHolds = useMemo(() => {
    const left = x0 - delta;
    const right = x0 + delta;
    if (fnId === 'inv') {
      if (left <= 0) return false;
      return Math.abs(1 / left - 1 / x0) <= eps + 1e-9 && Math.abs(1 / right - 1 / x0) <= eps + 1e-9;
    }
    // Exact analytic check for f(x) = x^2 on open interval (x0 - delta; x0 + delta)
    const maxDiffLeft = Math.abs(left * left - y0);
    const maxDiffRight = Math.abs(right * right - y0);
    const maxDiffZero = left < 0 && right > 0 ? Math.abs(0 - y0) : 0;
    return Math.max(maxDiffLeft, maxDiffRight, maxDiffZero) <= eps + 1e-9;
  }, [fnId, x0, y0, eps, delta]);

  const sx = (x: number, min = xMin, max = xMax) =>
    PAD.l + ((x - min) / (max - min)) * (W - PAD.l - PAD.r);
  const sy = (y: number, min = yMin, max = yMax) =>
    PAD.t + (1 - (y - min) / (max - min)) * (H - PAD.t - PAD.b);

  const curvePath = useMemo(() => {
    const segs: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const x = xMin + ((xMax - xMin) * i) / 80;
      const y = Math.min(yMax, Math.max(yMin, f(x)));
      segs.push(`${i === 0 ? 'M' : 'L'} ${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`);
    }
    return segs.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fnId]);

  const ivtF = (x: number) => x * x * x - x - 1;
  const ivtPath = useMemo(() => {
    const segs: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = 1 + i / 60;
      const y = x * x * x - x - 1;
      const px = PAD.l + (x - 1) * (W - PAD.l - PAD.r);
      const py = PAD.t + (1 - (y - -1.5) / 7.0) * (H - PAD.t - PAD.b);
      segs.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    return segs.join(' ');
  }, []);

  const handleBisect = () => {
    const mid = (ivtA + ivtB) / 2;
    if (ivtF(mid) < 0) setIvtA(mid);
    else setIvtB(mid);
    setIvtSteps((s) => s + 1);
    setFeedback(null);
  };

  const handleCheckChallenge = () => {
    const key = `eps_delta_ivt:ch${challengeIdx + 1}`;
    if (challengeIdx === 0) {
      const ok = tab === 'eps_delta' && fnId === 'sq' && Math.abs(x0 - 2.0) < 0.08 && Math.abs(eps - 0.5) < 0.05 && boxHolds;
      if (ok) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg:
            t.vlEpsDeltaCh1Ok ||
            'Exact! Near x₀ = 2, f′(2) = 4 is steeper, so δ must shrink (δ ≤ 0.12) to stay inside ε = 0.5.'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlEpsDeltaCh1Fail ||
            'On f(x)=x², set x₀ = 2.0, ε = 0.5, and shrink δ until the vertical box stays green.'
        });
      }
    } else if (challengeIdx === 1) {
      const ok = tab === 'eps_delta' && fnId === 'inv' && Math.abs(delta - 0.1) < 0.02 && !boxHolds;
      if (ok) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: t.vlEpsDeltaCh2Ok || 'Verified! No single δ = 0.1 works uniformly for 1/x near 0.'
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlEpsDeltaCh2Fail ||
            'Switch to f(x)=1/x, keep δ = 0.1, and move x₀ closer to 0 until the box overflows (turns red).'
        });
      }
    } else {
      const ok = tab === 'ivt' && ivtSteps >= 4 && ivtB - ivtA <= 0.0626;
      if (ok) {
        playDiscovery();
        onCompleteChallenge(key, 20);
        setFeedback({
          ok: true,
          msg: (t.vlEpsDeltaCh3Ok || 'IVT Bisection nailed! Root c ∈ [{a}; {b}] (width {w}).')
            .replace('{a}', ivtA.toFixed(4))
            .replace('{b}', ivtB.toFixed(4))
            .replace('{w}', (ivtB - ivtA).toFixed(4))
        });
      } else {
        playFizzle();
        setFeedback({
          ok: false,
          msg:
            t.vlEpsDeltaCh3Fail ||
            'Open the IVT Bisection tab and bisect at least 4 times until b − a ≤ 0.0625.'
        });
      }
    }
  };

  const prompts = [
    t.vlEpsDeltaCh1Prompt || 'Ch. 1: On f(x)=x², move to x₀ = 2.0 with ε = 0.5 and shrink δ until the box holds.',
    t.vlEpsDeltaCh2Prompt || 'Ch. 2: On f(x)=1/x with δ = 0.1, move x₀ toward 0 to break uniform continuity.',
    t.vlEpsDeltaCh3Prompt || 'Ch. 3: Use IVT Bisection to trap the root of x³−x−1=0 in width ≤ 0.0625 (4 steps).'
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => { setTab('eps_delta'); setFeedback(null); }}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
            tab === 'eps_delta'
              ? 'bg-axiom/15 text-axiom border-axiom/45'
              : 'bg-subtle text-ink-secondary border-line-subtle'
          }`}
        >
          {t.vlEpsDeltaTabContinuity || 'ε-δ Continuity'}
        </button>
        <button
          type="button"
          onClick={() => { setTab('ivt'); setFeedback(null); }}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
            tab === 'ivt'
              ? 'bg-axiom/15 text-axiom border-axiom/45'
              : 'bg-subtle text-ink-secondary border-line-subtle'
          }`}
        >
          {t.vlEpsDeltaTabIvt || 'IVT Bisection Lab'}
        </button>
        {tab === 'eps_delta' && (
          <div className="ml-auto flex gap-1">
            {(['sq', 'inv'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFnId(id);
                  setX0(id === 'sq' ? 1.0 : 0.8);
                  setFeedback(null);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-mono border ${
                  fnId === id
                    ? 'bg-elevated text-ink border-line-strong'
                    : 'bg-subtle text-ink-muted border-line-subtle'
                }`}
              >
                {id === 'sq' ? 'f(x)=x²' : 'f(x)=1/x'}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'eps_delta' ? (
        <>
          <div className="rounded-xl bg-subtle/60 border border-line-subtle p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full max-w-[560px] mx-auto block"
              role="img"
              aria-label={`Epsilon-delta continuity plot for ${fnId === 'sq' ? 'f(x)=x^2' : 'f(x)=1/x'} at x0=${x0.toFixed(2)}, epsilon=${eps.toFixed(2)}, delta=${delta.toFixed(2)}`}
            >
              <rect
                x={PAD.l}
                y={Math.max(PAD.t, sy(y0 + eps))}
                width={W - PAD.l - PAD.r}
                height={Math.max(0, Math.min(H - PAD.b, sy(y0 - eps)) - Math.max(PAD.t, sy(y0 + eps)))}
                fill="rgb(var(--accent-success))"
                opacity={0.1}
              />
              <rect
                x={Math.max(PAD.l, sx(x0 - delta))}
                y={PAD.t}
                width={Math.max(0, Math.min(W - PAD.r, sx(x0 + delta)) - Math.max(PAD.l, sx(x0 - delta)))}
                height={H - PAD.t - PAD.b}
                fill={boxHolds ? 'rgb(var(--accent-success))' : 'rgb(var(--accent-danger))'}
                opacity={0.18}
              />
              <path d={curvePath} fill="none" stroke="rgb(var(--accent-axiom))" strokeWidth={2.2} />
              <circle cx={sx(x0)} cy={sy(Math.min(yMax, y0))} r={4.5} fill={boxHolds ? 'rgb(var(--accent-success))' : 'rgb(var(--accent-danger))'} />
            </svg>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between"><span>x₀</span><span className="font-mono font-bold">{x0.toFixed(2)}</span></div>
              <input type="range" min={0.2} max={fnId === 'sq' ? 2.4 : 1.8} step={0.05} value={x0} onChange={(e) => { setX0(Number(e.target.value)); setFeedback(null); }} className="w-full accent-sky-500" />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between"><span>ε</span><span className="font-mono font-bold">{eps.toFixed(2)}</span></div>
              <input type="range" min={0.1} max={1.5} step={0.05} value={eps} onChange={(e) => { setEps(Number(e.target.value)); setFeedback(null); }} className="w-full accent-emerald-500" />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between"><span>δ</span><span className="font-mono font-bold">{delta.toFixed(2)}</span></div>
              <input type="range" min={0.02} max={0.5} step={0.02} value={delta} onChange={(e) => { setDelta(Number(e.target.value)); setFeedback(null); }} className="w-full accent-amber-500" />
            </label>
          </div>
          <div className={`text-xs font-mono px-3 py-1.5 rounded-lg border ${boxHolds ? 'bg-success/10 border-success/35 text-success' : 'bg-danger/10 border-danger/35 text-danger'}`}>
            {boxHolds
              ? t.vlEpsDeltaStatusHolds || '✓ f((x₀−δ; x₀+δ)) ⊆ (f(x₀)−ε; f(x₀)+ε)'
              : t.vlEpsDeltaStatusOverflow || '✗ Overflow! Some x with |x−x₀| < δ leaves the ε-band.'}
          </div>
        </>
      ) : (
        <>
          <div className="rounded-xl bg-subtle/60 border border-line-subtle p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full max-w-[560px] mx-auto block"
              role="img"
              aria-label={`IVT bisection plot for x^3-x-1 on [${ivtA.toFixed(4)}; ${ivtB.toFixed(4)}] after ${ivtSteps} steps`}
            >
              <line x1={PAD.l} x2={W - PAD.r} y1={sy(0, -1.5, 5.5)} y2={sy(0, -1.5, 5.5)} stroke="currentColor" opacity={0.35} />
              <rect x={sx(ivtA, 1, 2)} y={PAD.t} width={Math.max(2, sx(ivtB, 1, 2) - sx(ivtA, 1, 2))} height={H - PAD.t - PAD.b} fill="rgb(var(--accent-brand))" opacity={0.18} />
              <path d={ivtPath} fill="none" stroke="rgb(var(--accent-axiom))" strokeWidth={2.2} />
              <circle cx={sx(ivtA, 1, 2)} cy={sy(ivtF(ivtA), -1.5, 5.5)} r={4} fill="rgb(var(--accent-danger))" />
              <circle cx={sx(ivtB, 1, 2)} cy={sy(ivtF(ivtB), -1.5, 5.5)} r={4} fill="rgb(var(--accent-success))" />
            </svg>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-ink-secondary">
              {(t.vlEpsDeltaIvtReadout || '[{a}; {b}] · width = {w} · steps = {steps}')
                .replace('{a}', ivtA.toFixed(4))
                .replace('{b}', ivtB.toFixed(4))
                .replace('{w}', (ivtB - ivtA).toFixed(4))
                .replace('{steps}', String(ivtSteps))}
            </span>
            <div className="flex gap-1.5">
              <button type="button" onClick={handleBisect} className="px-3 py-1 rounded-lg bg-brand text-ink-inverse font-semibold">
                {t.vlEpsDeltaBisectBtn || 'Bisect Interval'}
              </button>
              <button type="button" onClick={() => { setIvtA(1); setIvtB(2); setIvtSteps(0); setFeedback(null); }} className="p-1.5 rounded-lg bg-subtle border border-line-subtle text-ink-muted hover:text-ink" aria-label={t.resetBtn || 'Reset'}>
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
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
              {completedChallenges.has(`eps_delta_ivt:ch${i + 1}`) && <CheckCircle2 className="w-3 h-3 text-success" />}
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
