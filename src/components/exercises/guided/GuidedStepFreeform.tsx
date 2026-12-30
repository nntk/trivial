import { Check, CheckCircle2, RotateCcw, Sparkles, X } from 'lucide-react';
import type {
  AiTutorHandoffPayload,
  GuidedFreeformStep,
  Locale,
  PracticeExercise
} from '../../../types';
import { getLocalizedText } from '../../../utils/helpers';
import { MathText } from '../../../utils/math';
import type { UiTextMap } from '../../../i18n';

export interface GuidedStepFreeformProps {
  exercise: PracticeExercise;
  step: GuidedFreeformStep;
  freeformDraft: string;
  freeformComparing: boolean;
  freeformAiChecking: boolean;
  freeformAiFeedback: { passed: boolean; feedback: string } | null;
  hideReferenceCopy?: boolean;
  locale: Locale;
  t: UiTextMap;
  onChangeDraft: (next: string) => void;
  onStartCompare: () => void;
  onAiCheck: () => void;
  onCancelAiCheck: () => void;
  onAdvance: (extraAgain: number) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
}

export function GuidedStepFreeform({
  exercise,
  step,
  freeformDraft,
  freeformComparing,
  freeformAiChecking,
  freeformAiFeedback,
  hideReferenceCopy = false,
  locale,
  t,
  onChangeDraft,
  onStartCompare,
  onAiCheck,
  onCancelAiCheck,
  onAdvance,
  onAskAiExercise
}: GuidedStepFreeformProps) {
  return (
    <div className="space-y-2.5">
      <textarea
        rows={3}
        value={freeformDraft}
        onChange={(e) => onChangeDraft(e.target.value)}
        placeholder={t.aiProofPlaceholder}
        className="w-full rounded-xl bg-slate-950 border border-slate-700 p-2.5 text-base sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
      />
      {freeformDraft.trim() && (
        <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs text-slate-200">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 mr-2">
            {t.proofPreviewLabel}:
          </span>
          <MathText content={freeformDraft} cache={false} />
        </div>
      )}

      {!freeformComparing ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!freeformDraft.trim()}
            onClick={onStartCompare}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold transition"
          >
            {t.guidedCompareBtn}
          </button>
          {!hideReferenceCopy && (
            <button
              type="button"
              disabled={!freeformDraft.trim() || freeformAiChecking}
              onClick={onAiCheck}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/90 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{freeformAiChecking ? t.aiThinking : t.aiCheckProofToggle}</span>
            </button>
          )}
          {freeformAiChecking && (
            <button
              type="button"
              onClick={onCancelAiCheck}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-danger/10 hover:bg-danger/20 border border-danger/35 text-danger text-xs font-semibold transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.cancel}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/35 p-3 space-y-2.5 animate-pop">
          <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">
            {t.guidedCanonicalStep}
          </div>
          <div className="text-xs sm:text-sm text-slate-100 leading-relaxed">
            <MathText content={getLocalizedText(step.canonicalProofLine, locale)} />
          </div>
          {step.checklist.length > 0 && (
            <ul className="space-y-1 pt-1.5 border-t border-emerald-500/20 text-xs text-slate-300">
              {step.checklist.map((item, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <MathText content={getLocalizedText(item, locale)} />
                </li>
              ))}
            </ul>
          )}
          {freeformAiFeedback && (
            <div className="rounded-lg bg-slate-950/80 border border-sky-500/35 p-2.5 text-xs text-slate-200 space-y-2">
              <MathText content={freeformAiFeedback.feedback} rich />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onAskAiExercise(exercise, undefined, {
                      seedMessages: [
                        {
                          role: 'user',
                          content: `${t.guidedStepLabel} (${getLocalizedText(step.prompt, locale)}):\n${freeformDraft.trim()}`
                        },
                        {
                          role: 'assistant',
                          content: freeformAiFeedback.feedback
                        }
                      ]
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-[11px] font-medium transition"
                >
                  <Sparkles className="w-3 h-3 text-axiom" />
                  <span>{t.aiDiscussFeedbackBtn}</span>
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onAdvance(0)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t.guidedGotItBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onAdvance(1)}
              className="px-3 py-1.5 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.guidedNeededHelpBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
