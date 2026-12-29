import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Lock, ShieldCheck } from 'lucide-react';
import type {
  Locale,
  MisconceptionTag,
  ProofRubric,
  SelfCheckConfidence
} from '../../types';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import {
  clampOverrideRating,
  evaluateProofRubric,
  isRatingAllowed
} from '../../utils/rubric';

export interface ProofRubricPrefill {
  nonce: number;
  criteriaIds: string[];
  mistakeIds: string[];
  label?: string;
}

export interface ProofRubricPanelProps {
  rubric: ProofRubric;
  effortBypassed: boolean;
  hintsUsed: number;
  disabled?: boolean;
  submittedRating?: SelfCheckConfidence | null;
  prefill?: ProofRubricPrefill | null;
  locale: Locale;
  t: Record<string, string>;
  onConfirm: (result: {
    confidence: SelfCheckConfidence;
    pointsEarned: number;
    maxPoints: number;
    missedTags: MisconceptionTag[];
  }) => void;
}

export function ProofRubricPanel({
  rubric,
  effortBypassed,
  hintsUsed,
  disabled = false,
  submittedRating = null,
  prefill = null,
  locale,
  t,
  onConfirm
}: ProofRubricPanelProps) {
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [overrideRating, setOverrideRating] = useState<SelfCheckConfidence | null>(null);
  const [prefillBanner, setPrefillBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill || submittedRating !== null) return;
    const validCr = new Set(rubric.criteria.map((c) => c.id));
    const validMk = new Set((rubric.commonMistakes || []).map((m) => m.id));
    setCheckedIds(prefill.criteriaIds.filter((id) => validCr.has(id)));
    setFlaggedIds(prefill.mistakeIds.filter((id) => validMk.has(id)));
    setOverrideRating(null);
    setPrefillBanner(
      prefill.label || t.subPrefillNotice || 'Pre-filled from AI critique — review and confirm.'
    );
  }, [prefill, rubric, submittedRating, t.subPrefillNotice]);

  const evalResult = useMemo(
    () =>
      evaluateProofRubric({
        rubric,
        checkedCriteriaIds: checkedIds,
        flaggedMistakeIds: flaggedIds,
        effortBypassed,
        hintsUsed
      }),
    [rubric, checkedIds, flaggedIds, effortBypassed, hintsUsed]
  );

  const effectiveRating = overrideRating
    ? clampOverrideRating(evalResult.maxAllowedRating, overrideRating)
    : evalResult.computedRating;

  const toggleCriterion = (id: string) => {
    if (disabled || submittedRating !== null) return;
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleMistake = (id: string) => {
    if (disabled || submittedRating !== null) return;
    setFlaggedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const capMessage =
    evalResult.capReason === 'fatal_flaw'
      ? t.rubricCapFatal || 'Capped at Again: fatal flaw flagged.'
      : evalResult.capReason === 'below_pass'
      ? t.rubricCapBelowPass || 'Below 65% of exam points → Again.'
      : evalResult.capReason === 'effort_bypass'
      ? t.rubricCapEffortBypass || 'Capped at Good: solution revealed before attempt.'
      : evalResult.capReason === 'hints_used'
      ? t.rubricCapHintsUsed || 'Capped at Good: hints used during this attempt.'
      : null;

  return (
    <div className="pt-3 border-t border-emerald-500/25 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
          <span>{t.rubricTitle || 'Structured Proof Rubric'}</span>
        </div>
        <div className="text-xs font-mono font-bold text-slate-100 px-2 py-0.5 rounded-md bg-slate-900/70 border border-slate-700/80">
          {evalResult.pointsEarned} / {evalResult.maxPoints} {t.pointsShort || 'pts'} (
          {Math.round(evalResult.pct * 100)}%)
        </div>
      </div>

      {prefillBanner && submittedRating === null && (
        <div className="rounded-lg bg-axiom/12 border border-axiom/35 px-2.5 py-1.5 text-[11px] font-medium text-axiom">
          {prefillBanner}
        </div>
      )}

      {/* Criteria checklist */}
      <div className="space-y-1.5">
        {rubric.criteria.map((cr) => {
          const checked = checkedIds.includes(cr.id);
          return (
            <button
              key={cr.id}
              type="button"
              disabled={disabled || submittedRating !== null}
              aria-pressed={checked}
              onClick={() => toggleCriterion(cr.id)}
              className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg border text-xs sm:text-sm transition ${
                checked
                  ? 'bg-emerald-900/45 border-emerald-400/60 text-emerald-50'
                  : 'bg-slate-950/60 border-slate-700/80 text-slate-200 hover:border-emerald-400/40'
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded shrink-0 flex items-center justify-center border ${
                  checked
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                    : 'bg-slate-900 border-slate-600'
                }`}
              >
                {checked && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <div className="min-w-0 flex-1 leading-snug">
                <MathText content={getLocalizedText(cr.label, locale)} />
              </div>
              <span className="shrink-0 font-mono text-[11px] font-semibold text-amber-300">
                +{cr.points}
              </span>
            </button>
          );
        })}
      </div>

      {/* Common mistakes / fatal flaw flags */}
      {rubric.commonMistakes && rubric.commonMistakes.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-rose-300/90 inline-flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            <span>{t.rubricMistakesLabel || 'Common Mistakes / Pitfalls'}</span>
          </div>
          {rubric.commonMistakes.map((mk) => {
            const flagged = flaggedIds.includes(mk.id);
            return (
              <button
                key={mk.id}
                type="button"
                disabled={disabled || submittedRating !== null}
                aria-pressed={flagged}
                onClick={() => toggleMistake(mk.id)}
                className={`w-full text-left flex items-start gap-2.5 p-2 rounded-lg border text-xs transition ${
                  flagged
                    ? 'bg-rose-950/60 border-rose-400/70 text-rose-100'
                    : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:border-rose-400/40'
                }`}
              >
                <span
                  className={`mt-0.5 w-3.5 h-3.5 rounded shrink-0 flex items-center justify-center border ${
                    flagged
                      ? 'bg-rose-500 border-rose-400 text-white'
                      : 'bg-slate-900 border-slate-600'
                  }`}
                >
                  {flagged && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <div className="min-w-0 flex-1 leading-snug">
                  <MathText content={getLocalizedText(mk.label, locale)} />
                </div>
                {mk.fatal && (
                  <span className="shrink-0 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-400/40">
                    {t.rubricFatalBadge || 'Fatal'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Rating summary + downward-only override */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-emerald-500/20">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span>{t.rubricOverrideLabel || 'SM-2 Rating (downward override only):'}</span>
            {(['again', 'good', 'easy'] as const).map((cand) => {
              const allowed = isRatingAllowed(evalResult.maxAllowedRating, cand);
              const active = (submittedRating ?? effectiveRating) === cand;
              const label =
                cand === 'again'
                  ? t.rateAgain
                  : cand === 'good'
                  ? t.rateGood
                  : t.rateEasy;
              const cls =
                cand === 'again'
                  ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                  : cand === 'good'
                  ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                  : 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100';
              return (
                <button
                  key={cand}
                  type="button"
                  aria-pressed={active}
                  disabled={!allowed || disabled || submittedRating !== null}
                  onClick={() => setOverrideRating(cand)}
                  title={!allowed ? capMessage || undefined : undefined}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold transition ${
                    active
                      ? `${cls} ring-2 ring-white/60`
                      : allowed
                      ? 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                      : 'border-slate-800/70 bg-slate-950/60 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  {!allowed && <Lock className="w-2.5 h-2.5" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          {capMessage && (
            <div className="text-[11px] text-amber-300/90">{capMessage}</div>
          )}
        </div>

        <button
          type="button"
          disabled={disabled || submittedRating !== null}
          onClick={() =>
            onConfirm({
              confidence: effectiveRating,
              pointsEarned: evalResult.pointsEarned,
              maxPoints: evalResult.maxPoints,
              missedTags: evalResult.missedMisconceptionTags
            })
          }
          className={`shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
            submittedRating !== null
              ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-500/40 cursor-default'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
          }`}
        >
          {submittedRating !== null
            ? `✓ ${t.rubricRecorded || 'Recorded'}`
            : t.rubricSubmitBtn || 'Confirm Rubric & Rate'}
        </button>
      </div>
    </div>
  );
}
