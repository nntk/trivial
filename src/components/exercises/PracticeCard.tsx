import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
  Sparkles,
  X
} from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  ExerciseMasteryRecord,
  GuidedProofTier,
  LeanVerification,
  Locale,
  MathCard,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence,
  StagedProofCritique
} from '../../types';
import { MathText } from '../../utils/math';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import { deterministicShuffle } from '../../utils/shuffle';
import { getMasteryLevel, isExerciseDue } from '../../utils/mastery';
import { computePrerequisiteDiagnostics } from '../../utils/ai/aiPrompts';
import { ExerciseSubFallback } from './ExerciseSubFallback';
import { SoftEffortGate } from './SoftEffortGate';
import { ProofRubricPanel, type ProofRubricPrefill } from './ProofRubricPanel';
import { PrerequisiteRepairBanner } from './PrerequisiteRepairBanner';
import {
  type ExerciseAttemptPayload,
  getDifficultyDot,
  getDifficultyLabel,
  getKindLabel,
  getMasteryBadgeMeta
} from './exerciseHelpers';

const ProofWorkspace = lazy(() =>
  import('./ProofWorkspace').then((m) => ({ default: m.ProofWorkspace }))
);
const GuidedProofBuilder = lazy(() =>
  import('./GuidedProofBuilder').then((m) => ({ default: m.GuidedProofBuilder }))
);

export interface PracticeCardProps {
  exercise: PracticeExercise;
  stageLabel: string;
  cardMap: Record<string, MathCard>;
  isSolved: boolean;
  masteryRecord?: ExerciseMasteryRecord;
  guidedTier?: GuidedProofTier;
  resetEpoch?: number;
  locale: Locale;
  t: Record<string, string>;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number | void;
  onGuidedTierChange?: (exerciseId: string, tier: GuidedProofTier) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
  onOpenVisualLab?: (visualLabId: NonNullable<PracticeExercise['visualLabId']>) => void;
  onInspectCard: (cardId: string) => void;
  onInspectLean: (receipt: LeanVerification) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
  stagedCritique?: StagedProofCritique | null;
  onAcknowledgeStagedCritique?: (critiqueId: string) => void;
  onDraftSnapshotChange?: (snap: {
    exerciseId: string;
    draftText: string;
    imageDataUrl: string | null;
  }) => void;
}

export const PracticeCard = memo(function PracticeCard({
  exercise,
  stageLabel,
  cardMap,
  isSolved,
  masteryRecord,
  guidedTier = 'scaffolded',
  resetEpoch = 0,
  locale,
  t,
  aiConfig,
  aiContext,
  onRecordAttempt,
  onGuidedTierChange,
  onRecordMisconception,
  onOpenVisualLab,
  onInspectCard,
  onInspectLean,
  onAskAiExercise,
  stagedCritique = null,
  onAcknowledgeStagedCritique,
  onDraftSnapshotChange
}: PracticeCardProps) {
  const [selectedBool, setSelectedBool] = useState<boolean | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selfRated, setSelfRated] = useState<SelfCheckConfidence | null>(null);
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [showEffortGate, setShowEffortGate] = useState<boolean>(false);
  const [effortSatisfied, setEffortSatisfied] = useState<boolean>(false);
  const [effortBypassed, setEffortBypassed] = useState<boolean>(false);
  const [aiSuggestedRating, setAiSuggestedRating] = useState<SelfCheckConfidence | null>(null);
  const [rubricPrefill, setRubricPrefill] = useState<ProofRubricPrefill | null>(null);
  const [injectedDraft, setInjectedDraft] = useState<{ text: string; nonce: number } | null>(null);
  const [localResetEpoch, setLocalResetEpoch] = useState<number>(0);
  const hadProgressRef = useRef<boolean>(Boolean(masteryRecord || isSolved));

  // Reset local card UI and child workspaces when course progress is reset while staying on Exercises
  useEffect(() => {
    if (masteryRecord || isSolved) {
      hadProgressRef.current = true;
    } else if (hadProgressRef.current) {
      hadProgressRef.current = false;
      setSelectedBool(null);
      setSelectedOption(null);
      setSelfRated(null);
      setRevealedHints(0);
      setShowSolution(false);
      setShowEffortGate(false);
      setEffortSatisfied(false);
      setEffortBypassed(false);
      setAiSuggestedRating(null);
      setRubricPrefill(null);
      setInjectedDraft(null);
      setLocalResetEpoch((n) => n + 1);
    }
  }, [masteryRecord, isSolved]);

  useEffect(() => {
    if (resetEpoch > 0) {
      setSelectedBool(null);
      setSelectedOption(null);
      setSelfRated(null);
      setRevealedHints(0);
      setShowSolution(false);
      setShowEffortGate(false);
      setEffortSatisfied(false);
      setEffortBypassed(false);
      setAiSuggestedRating(null);
      setRubricPrefill(null);
      setInjectedDraft(null);
    }
  }, [resetEpoch]);

  const shuffledOptions = useMemo(
    () => (exercise.options ? deterministicShuffle(exercise.options, `mc:${exercise.id}`) : []),
    [exercise.id, exercise.options]
  );

  const childResetKey = `${exercise.id}:${resetEpoch}:${localResetEpoch}`;

  const masteryLevel = getMasteryLevel(masteryRecord, isSolved);
  const due = isExerciseDue(masteryRecord);
  const masteryBadge = getMasteryBadgeMeta(masteryLevel, t);

  const isAnswered =
    (exercise.kind === 'true_false' && selectedBool !== null) ||
    (exercise.kind === 'multiple_choice' && selectedOption !== null);

  const isCorrect =
    (exercise.kind === 'true_false' && selectedBool === exercise.correctBool) ||
    (exercise.kind === 'multiple_choice' && selectedOption === exercise.correctOptionId);

  const handleBoolChoice = (val: boolean) => {
    if (isAnswered) return;
    const correct = val === exercise.correctBool;
    setSelectedBool(val);
    setShowSolution(true);
    onRecordAttempt({
      exercise,
      correct,
      hintsUsed: revealedHints,
      mode: 'practice',
      misconceptionTags: !correct && exercise.misconceptionTag ? [exercise.misconceptionTag] : undefined
    });
  };

  const handleOptionChoice = (optId: string) => {
    if (isAnswered) return;
    const correct = optId === exercise.correctOptionId;
    setSelectedOption(optId);
    setShowSolution(true);
    onRecordAttempt({
      exercise,
      correct,
      hintsUsed: revealedHints,
      mode: 'practice',
      misconceptionTags: !correct && exercise.misconceptionTag ? [exercise.misconceptionTag] : undefined
    });
  };

  const handleSelfRate = (
    confidence: SelfCheckConfidence,
    missedTags?: MisconceptionTag[]
  ) => {
    if (selfRated !== null) return;
    setSelfRated(confidence);
    onRecordAttempt({
      exercise,
      correct: confidence !== 'again',
      hintsUsed: revealedHints,
      mode: 'practice',
      confidence,
      effortBypassed,
      misconceptionTags: missedTags
    });
  };

  const handleToggleSolution = () => {
    if (showSolution) {
      setShowSolution(false);
      return;
    }
    if (exercise.kind === 'self_check' && !isSolved && !effortSatisfied && !effortBypassed) {
      setShowEffortGate(true);
      return;
    }
    setShowSolution(true);
  };

  const showPrereqRepair =
    (isAnswered && !isCorrect) || selfRated === 'again';

  const exercisePrerequisites = useMemo(() => {
    if (!showPrereqRepair) return [];
    return computePrerequisiteDiagnostics({
      course: aiContext.course,
      locale,
      unlockedSet: new Set(aiContext.unlockedCardIds || []),
      cardRecall: aiContext.cardRecallMap,
      exerciseMastery: aiContext.exerciseMasteryMap,
      activeExercise: exercise
    });
  }, [
    showPrereqRepair,
    aiContext.course,
    aiContext.unlockedCardIds,
    aiContext.cardRecallMap,
    aiContext.exerciseMasteryMap,
    locale,
    exercise
  ]);

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-colors duration-200 ${
        isAnswered
          ? isCorrect
            ? 'animate-pop bg-surface border-success/55'
            : 'animate-shake bg-surface border-danger/55'
          : masteryLevel === 'mastered'
          ? 'bg-surface border-brand/35'
          : isSolved
          ? 'bg-surface border-success/30'
          : 'bg-surface border-line-subtle hover:border-line'
      }`}
    >
      {/* Calm Typographic Metadata Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
            <span className={`w-1.5 h-1.5 rounded-full ${getDifficultyDot(exercise.difficulty)}`} />
            <span>{getDifficultyLabel(exercise.difficulty, t)}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{getKindLabel(exercise.kind, t)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px]">{stageLabel}</span>
          {exercise.verification && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onInspectLean(exercise.verification!)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-theorem hover:underline transition"
                title={exercise.verification.theoremName}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>{t.leanVerifiedBadge}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {due && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-danger/12 text-danger border border-danger/30">
              <RotateCcw className="w-2.5 h-2.5" />
              <span>{t.dueShort}</span>
            </span>
          )}
          {masteryLevel !== 'not_started' && (
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border ${masteryBadge.cls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${masteryBadge.dot}`} />
              <span>{masteryBadge.label}</span>
            </span>
          )}
        </div>
      </div>

      {/* Title & Prompt */}
      <h3 className="text-base sm:text-lg font-semibold text-ink mb-2.5 leading-snug">
        <MathText content={getLocalizedText(exercise.title, locale)} />
      </h3>
      <div className="text-sm sm:text-[15px] text-ink leading-relaxed bg-subtle/80 border border-line-subtle rounded-xl p-4 mb-4">
        <MathText content={getLocalizedText(exercise.prompt, locale)} />
      </div>

      {/* Interactive Answer Controls */}
      {exercise.kind === 'true_false' && (
        <div className="flex gap-2.5 mb-3.5">
          {[true, false].map((val) => {
            const chosen = selectedBool === val;
            const correct = exercise.correctBool === val;
            let cls =
              'flex-1 py-2.5 px-3.5 rounded-xl border text-sm sm:text-[15px] font-semibold transition ';
            if (!isAnswered) {
              cls +=
                'bg-slate-800/90 border-slate-600/90 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800';
            } else if (correct) {
              cls += 'bg-emerald-950/65 border-emerald-400 text-emerald-100';
            } else if (chosen) {
              cls += 'bg-rose-950/65 border-rose-400 text-rose-100';
            } else {
              cls += 'bg-slate-900/60 border-slate-800 text-slate-400';
            }
            return (
              <button
                key={String(val)}
                type="button"
                disabled={isAnswered}
                onClick={() => handleBoolChoice(val)}
                className={`${cls} inline-flex items-center justify-center gap-1.5`}
              >
                {val ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                <span>{val ? t.trueLabel : t.falseLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {exercise.kind === 'multiple_choice' && shuffledOptions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3.5">
          {shuffledOptions.map((opt) => {
            const chosen = selectedOption === opt.id;
            const correct = exercise.correctOptionId === opt.id;
            let cls = 'text-left p-3.5 rounded-xl border text-sm sm:text-[15px] leading-relaxed transition ';
            if (!isAnswered) {
              cls +=
                'bg-slate-800/80 border-slate-600/90 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800';
            } else if (correct) {
              cls += 'bg-emerald-950/65 border-emerald-400 text-emerald-50';
            } else if (chosen) {
              cls += 'bg-rose-950/65 border-rose-400 text-rose-50';
            } else {
              cls += 'bg-slate-900/60 border-slate-800 text-slate-400';
            }
            return (
              <button
                key={opt.id}
                disabled={isAnswered}
                onClick={() => handleOptionChoice(opt.id)}
                className={cls}
              >
                <MathText content={getLocalizedText(opt.text, locale)} />
              </button>
            );
          })}
        </div>
      )}

      {/* Instant feedback for auto-graded items */}
      {isAnswered && (
        <div
          role={isCorrect ? 'status' : 'alert'}
          aria-live="polite"
          className={`text-sm font-medium px-3.5 py-2.5 rounded-xl mb-3 border inline-flex items-center gap-2 w-full ${
            isCorrect
              ? 'bg-emerald-950/45 border-emerald-400/45 text-emerald-200'
              : 'bg-rose-950/45 border-rose-400/45 text-rose-200'
          }`}
        >
          {isCorrect ? <Check className="w-4 h-4 shrink-0" /> : <X className="w-4 h-4 shrink-0" />}
          <span>{isCorrect ? t.correctFeedback : t.incorrectFeedback}</span>
        </div>
      )}

      {/* Progressive 3-Tier Socratic Hints */}
      {revealedHints > 0 && (
        <div className="space-y-2 mb-3.5">
          {exercise.hints.slice(0, revealedHints).map((h, idx) => (
            <div
              key={idx}
              className="text-sm text-ink bg-amber-950/25 border border-brand/30 rounded-xl px-3.5 py-2.5 leading-relaxed flex items-start gap-2"
            >
              <Lightbulb className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold text-brand-text mr-1.5">
                  {exercise.hints.length >= 2
                    ? idx === 0
                      ? t.hintTier1 || 'Tier 1: Strategy'
                      : idx === 1
                      ? t.hintTier2 || 'Tier 2: Key Setup'
                      : t.hintTier3 || 'Tier 3: Blueprint'
                    : `#${idx + 1}`}
                  :
                </span>
                <MathText content={getLocalizedText(h, locale)} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Guided Multi-Step Proof Builder (Faded Proof Ladder) */}
      {exercise.kind === 'guided_proof' && (
        <Suspense fallback={<ExerciseSubFallback />}>
          <GuidedProofBuilder
            key={childResetKey}
            exercise={exercise}
            cardMap={cardMap}
            locale={locale}
            t={t}
            aiConfig={aiConfig}
            aiContext={aiContext}
            initialTier={guidedTier}
            onTierChange={(nextTier) => onGuidedTierChange?.(exercise.id, nextTier)}
            onRecordMisconception={onRecordMisconception}
            onAskAiExercise={onAskAiExercise}
            stagedCritique={stagedCritique}
            onAcknowledgeStagedCritique={onAcknowledgeStagedCritique}
            onDraftSnapshotChange={onDraftSnapshotChange}
            onComplete={({
              correct,
              effectiveHintsUsed,
              guidedTier: usedTier,
              effortBypassed: bypassed,
              confidence,
              misconceptionTags
            }) => {
              setShowSolution(true);
              onRecordAttempt({
                exercise,
                correct,
                hintsUsed: revealedHints + effectiveHintsUsed,
                mode: 'practice',
                guidedTier: usedTier,
                effortBypassed: bypassed,
                confidence,
                misconceptionTags
              });
            }}
          />
        </Suspense>
      )}

      {/* Visible Proof Workspace (Stylus Canvas + Photo + LaTeX Scratchpad) */}
      {exercise.kind === 'self_check' && (
        <Suspense fallback={<ExerciseSubFallback />}>
          <ProofWorkspace
            key={childResetKey}
            exercise={exercise}
            aiConfig={aiConfig}
            aiContext={aiContext}
            t={t}
            injectedDraft={injectedDraft}
            onAskAiExercise={onAskAiExercise}
            stagedCritique={stagedCritique}
            onAcknowledgeStagedCritique={onAcknowledgeStagedCritique}
            onDraftSnapshotChange={onDraftSnapshotChange}
            onHasWorkChange={(hasWork) => {
              if (hasWork) {
                setEffortSatisfied(true);
                setEffortBypassed(false);
              }
            }}
            onAiEvaluationComplete={(res) => {
              setAiSuggestedRating(res.suggestedRating);
              if (res.parsedCritique && res.parsedCritique.hasStructuredBlock) {
                setRubricPrefill({
                  nonce: Date.now(),
                  criteriaIds: res.parsedCritique.criteriaIds,
                  mistakeIds: res.parsedCritique.mistakeIds,
                  label:
                    res.parsedCritique.invalidCriteriaCount > 0
                      ? (
                          t.subPrefillInvalidNote ||
                          'Pre-filled from AI critique ({count} unknown ID(s) ignored) — review and confirm.'
                        ).replace('{count}', String(res.parsedCritique.invalidCriteriaCount))
                      : undefined
                });
              }
              if (res.hasStudentAttempt !== false) {
                setEffortSatisfied(true);
                setEffortBypassed(false);
              } else if (!effortSatisfied) {
                setEffortBypassed(true);
              }
              setShowEffortGate(false);
              setShowSolution(true);
            }}
          />
        </Suspense>
      )}

      {/* Action Bar: Hint + Visual Lab + Solution Toggle + Ask AI */}
      <div className="flex flex-wrap items-center gap-2">
        {revealedHints < exercise.hints.length && (
          <button
            type="button"
            onClick={() => setRevealedHints((n) => Math.min(n + 1, exercise.hints.length))}
            className="px-3 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-brand-text text-xs font-medium transition inline-flex items-center gap-1.5"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>
              {revealedHints === 0 ? t.showHint : t.nextHint} ({revealedHints}/
              {exercise.hints.length})
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={handleToggleSolution}
          className="px-3 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5"
        >
          {showSolution ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{showSolution ? t.hideSolution : t.showSolution}</span>
        </button>
        {exercise.visualLabId && onOpenVisualLab && (
          <button
            type="button"
            onClick={() => onOpenVisualLab(exercise.visualLabId!)}
            className="px-3 py-1.5 rounded-lg bg-axiom/10 hover:bg-axiom/20 border border-axiom/35 text-axiom text-xs font-medium transition inline-flex items-center gap-1.5"
          >
            <span>◈ {t.openVisualLabBtn || 'Visual Lab'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onAskAiExercise(exercise)}
          className="ml-auto px-2.5 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5 text-axiom" />
          <span>{t.askAiBtn}</span>
        </button>
      </div>

      {/* Soft Effort Gate with Honest Bypass */}
      {showEffortGate && !showSolution && (
        <SoftEffortGate
          hasNextHint={revealedHints < exercise.hints.length}
          t={t}
          onSubmitAttempt={(draft) => {
            if (draft.trim()) {
              setInjectedDraft({ text: draft.trim(), nonce: Date.now() });
            }
            setEffortSatisfied(true);
            setEffortBypassed(false);
            setShowEffortGate(false);
            setShowSolution(true);
          }}
          onRequestHint={() => {
            setRevealedHints((n) => Math.min(n + 1, exercise.hints.length));
            setShowEffortGate(false);
          }}
          onBypassReveal={() => {
            setEffortBypassed(true);
            setShowEffortGate(false);
            setShowSolution(true);
          }}
          onCancel={() => setShowEffortGate(false)}
        />
      )}

      {/* Solution Panel + Structured Point Rubric (or Legacy 3-Button Fallback) */}
      {showSolution && (
        <div className="mt-3.5 p-4 rounded-xl bg-emerald-950/35 border border-emerald-400/40 space-y-3 animate-pop">
          <div className="text-xs uppercase tracking-wider font-bold text-emerald-300">
            {t.solutionTitle}
          </div>
          <div className="text-sm sm:text-[15px] text-slate-100 leading-relaxed">
            <MathText content={getLocalizedText(exercise.solution, locale)} />
          </div>
          {exercise.kind === 'self_check' && exercise.rubric && (
            <ProofRubricPanel
              rubric={exercise.rubric}
              effortBypassed={effortBypassed}
              hintsUsed={revealedHints}
              submittedRating={selfRated}
              prefill={rubricPrefill}
              locale={locale}
              t={t}
              onConfirm={({ confidence, missedTags }) => handleSelfRate(confidence, missedTags)}
            />
          )}
          {exercise.kind === 'self_check' && !exercise.rubric && (
            <div className="pt-2.5 border-t border-emerald-500/25 space-y-2">
              <div className="text-xs text-slate-300">
                {effortBypassed
                  ? t.rubricCapEffortBypass || 'Solution revealed before attempt — Easy is capped at Good.'
                  : t.selfRatePrompt}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={selfRated !== null}
                  onClick={() => handleSelfRate('again')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    selfRated === 'again'
                      ? 'ring-2 ring-rose-400 bg-rose-600/40 text-rose-100 border-rose-400'
                      : selfRated !== null
                      ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                      : aiSuggestedRating === 'again'
                      ? 'ring-2 ring-rose-400 bg-rose-500/25 text-rose-200 border-rose-400/60'
                      : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/40'
                  }`}
                >
                  ↻ {t.rateAgain}
                </button>
                <button
                  disabled={selfRated !== null}
                  onClick={() => handleSelfRate('good')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    selfRated === 'good'
                      ? 'ring-2 ring-sky-400 bg-sky-600/40 text-sky-100 border-sky-400'
                      : selfRated !== null
                      ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                      : aiSuggestedRating === 'good'
                      ? 'ring-2 ring-sky-400 bg-sky-500/25 text-sky-200 border-sky-400/60'
                      : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border-sky-500/40'
                  }`}
                >
                  ✓ {t.rateGood}
                </button>
                <button
                  disabled={selfRated !== null || effortBypassed}
                  onClick={() => handleSelfRate('easy')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    selfRated === 'easy'
                      ? 'ring-2 ring-emerald-400 bg-emerald-600/40 text-emerald-100 border-emerald-400'
                      : selfRated !== null || effortBypassed
                      ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                      : aiSuggestedRating === 'easy'
                      ? 'ring-2 ring-emerald-400 bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-500/40'
                  }`}
                >
                  ★ {t.rateEasy}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inline Offline Prerequisite Back-Chaining on Failed Attempts */}
      {showPrereqRepair && exercisePrerequisites.length > 0 && (
        <PrerequisiteRepairBanner
          diagnostics={exercisePrerequisites}
          t={t}
          onInspectCard={onInspectCard}
        />
      )}

      {/* Related Cards */}
      {exercise.relatedCardIds.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">{t.relatedCards}:</span>
          {exercise.relatedCardIds.map((cid) => {
            const c = cardMap[cid];
            if (!c) return null;
            return (
              <button
                key={cid}
                onClick={() => onInspectCard(cid)}
                className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/90 hover:bg-slate-700 text-sky-300 border border-slate-700/80 transition"
              >
                <MathText content={getCardText(c, locale).title} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
