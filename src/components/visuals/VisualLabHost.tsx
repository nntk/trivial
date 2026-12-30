import { lazy, Suspense } from 'react';
import { X } from 'lucide-react';
import type { VisualLabId } from '../../types';
import type { UiTextMap } from '../../i18n';

const EpsilonNSequenceLab = lazy(() =>
  import('./EpsilonNSequenceLab').then((m) => ({ default: m.EpsilonNSequenceLab }))
);
const EpsilonDeltaIvtLab = lazy(() =>
  import('./EpsilonDeltaIvtLab').then((m) => ({ default: m.EpsilonDeltaIvtLab }))
);
const LinearMap2DLab = lazy(() =>
  import('./LinearMap2DLab').then((m) => ({ default: m.LinearMap2DLab }))
);
const DerivIntegralLab = lazy(() =>
  import('./DerivIntegralLab').then((m) => ({ default: m.DerivIntegralLab }))
);

export interface VisualLabHostProps {
  labId: VisualLabId;
  completedChallenges: Set<string>;
  t: UiTextMap;
  onCompleteChallenge: (challengeKey: string, xpReward?: number) => void;
  onClose?: () => void;
}

export function VisualLabHost({
  labId,
  completedChallenges,
  t,
  onCompleteChallenge,
  onClose
}: VisualLabHostProps) {
  const labTitle =
    labId === 'eps_n'
      ? t.visualLabEpsNTitle || 'ε-N Sequence & Cauchy Explorer'
      : labId === 'eps_delta_ivt'
      ? t.visualLabEpsDeltaTitle || 'ε-δ Continuity & IVT Bisection Lab'
      : labId === 'deriv_integral'
      ? t.visualLabDerivIntegralTitle || 'Derivative & Riemann Sum Lab'
      : t.visualLabLinMapTitle || '2D Linear Map, Kernel/Image & Eigenspace Lab';

  return (
    <div className="rounded-2xl bg-surface border border-axiom/40 overflow-hidden shadow-lg">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-subtle/80 border-b border-line-subtle">
        <div className="text-xs sm:text-sm font-semibold text-axiom inline-flex items-center gap-1.5">
          <span>◈</span>
          <span>{labTitle}</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close || 'Close'}
            className="p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-4">
        <Suspense
          fallback={
            <div className="py-10 text-center text-xs text-ink-muted">
              {t.visualLabLoading || 'Loading interactive visual lab...'}
            </div>
          }
        >
          {labId === 'eps_n' && (
            <EpsilonNSequenceLab
              completedChallenges={completedChallenges}
              t={t}
              onCompleteChallenge={onCompleteChallenge}
            />
          )}
          {labId === 'eps_delta_ivt' && (
            <EpsilonDeltaIvtLab
              completedChallenges={completedChallenges}
              t={t}
              onCompleteChallenge={onCompleteChallenge}
            />
          )}
          {labId === 'linmap_2d' && (
            <LinearMap2DLab
              completedChallenges={completedChallenges}
              t={t}
              onCompleteChallenge={onCompleteChallenge}
            />
          )}
          {labId === 'deriv_integral' && (
            <DerivIntegralLab
              completedChallenges={completedChallenges}
              t={t}
              onCompleteChallenge={onCompleteChallenge}
            />
          )}
        </Suspense>
      </div>
    </div>
  );
}
