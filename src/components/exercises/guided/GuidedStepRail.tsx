import { AnimatePresence, motion } from 'framer-motion';
import { Check, Compass, FileText, RotateCcw, Target } from 'lucide-react';
import type { GuidedProofStep, Locale } from '../../../types';
import { MathText } from '../../../utils/math';
import { getLocalizedText } from '../../../utils/helpers';
import { getRoleMeta } from './guidedHelpers';
import type { UiTextMap } from '../../../i18n';

export interface GuidedStepRailProps {
  steps: GuidedProofStep[];
  completedStepIds: string[];
  completedSteps: GuidedProofStep[];
  accumulatedGivens: string[];
  activeGoalText: string | null;
  stepIdx: number;
  finished: boolean;
  locked: boolean;
  locale: Locale;
  t: UiTextMap;
  onRestart: () => void;
}

export function GuidedStepRail({
  steps,
  completedStepIds,
  completedSteps,
  accumulatedGivens,
  activeGoalText,
  stepIdx,
  finished,
  locked,
  locale,
  t,
  onRestart
}: GuidedStepRailProps) {
  return (
    <>
      {(accumulatedGivens.length > 0 || activeGoalText) && !finished && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-surface/80 border border-line-subtle p-2.5 text-xs">
          {accumulatedGivens.length > 0 && (
            <div className="space-y-1 min-w-0">
              <div className="text-[10px] uppercase tracking-wider font-bold text-axiom inline-flex items-center gap-1">
                <Compass className="w-3 h-3" />
                <span>{t.guidedGivenLabel || 'Given / Known'}</span>
              </div>
              <ul className="space-y-0.5 text-ink-secondary">
                {accumulatedGivens.map((g, gi) => (
                  <li key={gi} className="leading-snug flex items-start gap-1.5">
                    <span className="text-axiom">•</span>
                    <div className="min-w-0">
                      <MathText content={g} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {activeGoalText && (
            <div className="space-y-1 min-w-0 sm:border-l sm:border-line-subtle sm:pl-2.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-brand-text inline-flex items-center gap-1">
                <Target className="w-3 h-3" />
                <span>{t.guidedGoalLabel || 'Current Goal'}</span>
              </div>
              <div className="text-ink leading-snug">
                <MathText content={activeGoalText} />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {steps.map((st, idx) => {
            const done = completedStepIds.includes(st.id);
            const active = !finished && idx === stepIdx;
            const roleMeta = getRoleMeta(st.role, t);
            return (
              <span
                key={st.id}
                className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition ${
                  done
                    ? 'bg-success/12 text-success border-success/35'
                    : active
                    ? 'bg-elevated text-ink font-semibold border-line-strong'
                    : 'bg-surface text-ink-muted border-line-subtle'
                }`}
              >
                {done ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <span className="font-mono text-[10px]">{idx + 1}.</span>
                )}
                <span>{roleMeta.label}</span>
              </span>
            );
          })}
        </div>

        {finished && !locked && (
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t.markUnsolved}</span>
          </button>
        )}
      </div>

      {completedSteps.length > 0 && (
        <div className="pt-2.5 border-t border-line-subtle space-y-2">
          <div className="text-[11px] font-medium text-ink-muted flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-success">
              <FileText className="w-3.5 h-3.5" />
              <span>{t.guidedLiveProofTitle}</span>
            </span>
            {finished && <span className="font-mono font-semibold text-ink">∎ Q.E.D.</span>}
          </div>
          <div className="space-y-1.5">
            <AnimatePresence initial={false}>
              {completedSteps.map((st, idx) => {
                const rm = getRoleMeta(st.role, t);
                return (
                  <motion.div
                    key={st.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="flex items-start gap-2 text-sm text-ink leading-relaxed pl-2.5 border-l-2 border-success/50"
                  >
                    <span className="text-[11px] font-mono text-ink-muted mt-0.5 shrink-0">
                      {idx + 1}. [{rm.label}]
                    </span>
                    <div className="min-w-0">
                      <MathText content={getLocalizedText(st.canonicalProofLine, locale)} />
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}
    </>
  );
}
