import { lazy, Suspense } from 'react';
import { Check, Lightbulb } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  GuidedProofStep,
  Locale,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence,
  StagedProofCritique
} from '../../../types';
import { MathText } from '../../../utils/math';
import { getLocalizedText } from '../../../utils/helpers';
import { getRoleMeta } from './guidedHelpers';
import { SoftEffortGate } from '../SoftEffortGate';
import { ProofRubricPanel, type ProofRubricPrefill } from '../ProofRubricPanel';
import { ExerciseSubFallback } from '../ExerciseSubFallback';
import type { UiTextMap } from '../../../i18n';

const ProofWorkspace = lazy(() =>
  import('../ProofWorkspace').then((m) => ({ default: m.ProofWorkspace }))
);

export interface GuidedBlankPagePanelProps {
  exercise: PracticeExercise;
  steps: GuidedProofStep[];
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  locale: Locale;
  t: UiTextMap;
  blankUnlocked: boolean;
  blankBypassed: boolean;
  blankSubmittedRating: SelfCheckConfidence | null;
  blankChecklistDone: string[];
  blankHintsShown: number;
  externalHintsUsed?: number;
  locked?: boolean;
  examMode?: boolean;
  hideReferenceCopy?: boolean;
  blankRubricPrefill: ProofRubricPrefill | null;
  blankInjectedDraft: { text: string; nonce: number } | null;
  stagedCritique: StagedProofCritique | null;
  onAcknowledgeStagedCritique?: (critiqueId: string) => void;
  onDraftSnapshotChange?: (snap: {
    exerciseId: string;
    draftText: string;
    imageDataUrl: string | null;
  }) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
  onHasWorkChange: (hasWork: boolean) => void;
  onAiEvaluationComplete: (res: {
    feedback: string;
    suggestedRating: SelfCheckConfidence;
    parsedCritique?: {
      hasStructuredBlock: boolean;
      criteriaIds: string[];
      mistakeIds: string[];
      invalidCriteriaCount: number;
    };
    hasStudentAttempt?: boolean;
  }) => void;
  onSubmitEffortAttempt: (draft: string) => void;
  onRequestHint: () => void;
  onBypassReveal: () => void;
  onCancelEffortGate: () => void;
  onToggleChecklistStep: (stepId: string) => void;
  onBlankConfirm: (confidence: SelfCheckConfidence, missedTags: MisconceptionTag[]) => void;
}

export function GuidedBlankPagePanel({
  exercise,
  steps,
  aiConfig,
  aiContext,
  locale,
  t,
  blankUnlocked,
  blankBypassed,
  blankSubmittedRating,
  blankChecklistDone,
  blankHintsShown,
  externalHintsUsed = 0,
  locked = false,
  examMode = false,
  hideReferenceCopy = false,
  blankRubricPrefill,
  blankInjectedDraft,
  stagedCritique,
  onAcknowledgeStagedCritique,
  onDraftSnapshotChange,
  onAskAiExercise,
  onHasWorkChange,
  onAiEvaluationComplete,
  onSubmitEffortAttempt,
  onRequestHint,
  onBypassReveal,
  onCancelEffortGate,
  onToggleChecklistStep,
  onBlankConfirm
}: GuidedBlankPagePanelProps) {
  const totalHintsUsed = blankHintsShown + externalHintsUsed;
  const localHintsToRender =
    blankHintsShown > 0
      ? exercise.hints.slice(externalHintsUsed, externalHintsUsed + blankHintsShown)
      : [];

  return (
    <div className="space-y-3">
      <Suspense fallback={<ExerciseSubFallback />}>
        <ProofWorkspace
          exercise={exercise}
          aiConfig={aiConfig}
          aiContext={aiContext}
          t={t}
          injectedDraft={blankInjectedDraft}
          onAskAiExercise={onAskAiExercise}
          hideReferenceCopy={hideReferenceCopy}
          stagedCritique={stagedCritique}
          onAcknowledgeStagedCritique={onAcknowledgeStagedCritique}
          onDraftSnapshotChange={onDraftSnapshotChange}
          onHasWorkChange={onHasWorkChange}
          onAiEvaluationComplete={onAiEvaluationComplete}
        />
      </Suspense>

      {!examMode && (!blankUnlocked ? (
        !locked && (
          <SoftEffortGate
            hasNextHint={totalHintsUsed < exercise.hints.length}
            t={t}
            onSubmitAttempt={onSubmitEffortAttempt}
            onRequestHint={onRequestHint}
            onBypassReveal={onBypassReveal}
            onCancel={onCancelEffortGate}
          />
        )
      ) : (
        <div className="rounded-xl bg-emerald-950/35 border border-emerald-400/40 p-3.5 space-y-3 animate-pop">
          <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-300">
            {t.guidedLiveProofTitle} (∎ Q.E.D.)
          </div>
          <div className="space-y-1.5 text-sm text-ink leading-relaxed">
            {steps.map((st, idx) => (
              <div key={st.id} className="pl-2.5 border-l-2 border-emerald-400/50">
                <span className="text-[11px] font-mono text-theorem/80 mr-1.5">
                  {idx + 1}.
                </span>
                <MathText content={getLocalizedText(st.canonicalProofLine, locale)} />
              </div>
            ))}
          </div>

          {exercise.rubric ? (
            <ProofRubricPanel
              rubric={exercise.rubric}
              effortBypassed={blankBypassed}
              hintsUsed={totalHintsUsed}
              submittedRating={locked ? (blankSubmittedRating ?? 'again') : blankSubmittedRating}
              prefill={blankRubricPrefill}
              locale={locale}
              t={t}
              onConfirm={({ confidence, missedTags }) => {
                if (!locked) onBlankConfirm(confidence, missedTags);
              }}
            />
          ) : (
            <div className="pt-2.5 border-t border-emerald-500/25 space-y-2">
              <div className="text-[11px] text-slate-300">
                {t.guidedBlankChecklistPrompt || 'Verify every proof step in your own write-up:'}
              </div>
              <div className="space-y-1">
                {steps.map((st) => {
                  const checked = blankChecklistDone.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={locked || blankSubmittedRating !== null}
                      onClick={() => onToggleChecklistStep(st.id)}
                      className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                        checked
                          ? 'bg-emerald-900/45 border-emerald-400/60 text-emerald-50'
                          : 'bg-subtle border-line text-ink-secondary'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${checked ? 'opacity-100 text-emerald-300' : 'opacity-25'}`}
                      />
                      <span>{getRoleMeta(st.role, t).label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={locked || blankSubmittedRating !== null}
                  onClick={() => onBlankConfirm('again', [])}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-rose-200 border-rose-500/40"
                >
                  ↻ {t.rateAgain}
                </button>
                <button
                  type="button"
                  disabled={locked || blankSubmittedRating !== null}
                  onClick={() => onBlankConfirm('good', [])}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-sky-200 border-sky-500/40"
                >
                  ✓ {t.rateGood}
                </button>
                <button
                  type="button"
                  disabled={
                    locked ||
                    blankSubmittedRating !== null ||
                    blankBypassed ||
                    totalHintsUsed > 0 ||
                    blankChecklistDone.length < steps.length
                  }
                  onClick={() => onBlankConfirm('easy', [])}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-200 border-emerald-500/40"
                >
                  ★ {t.rateEasy}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}

      {localHintsToRender.length > 0 && (
        <div className="space-y-1.5">
          {localHintsToRender.map((h, i) => (
            <div
              key={externalHintsUsed + i}
              className="rounded-xl bg-brand/10 border border-brand/30 px-3 py-2 text-xs text-ink flex items-start gap-2"
            >
              <Lightbulb className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
              <div className="min-w-0">
                <MathText content={getLocalizedText(h, locale)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
