import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
  Sparkles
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
import type { ProofRubricPrefill } from './ProofRubricPanel';
import { PrerequisiteRepairBanner } from './PrerequisiteRepairBanner';
import { PracticeAnswerControls } from './PracticeAnswerControls';
import { PracticeSolutionPanel } from './PracticeSolutionPanel';
import {
  type ExerciseAttemptPayload,
  getDifficultyDot,
  getDifficultyLabel,
  getKindLabel,
  getMasteryBadgeMeta
} from './exerciseHelpers';
import type { UiTextMap } from '../../i18n';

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
  t: UiTextMap;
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
      effortBypassed,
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
      effortBypassed,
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
    if (exercise.kind === 'self_check' && (!isSolved || due) && !effortSatisfied && !effortBypassed) {
      setShowEffortGate(true);
      return;
    }
    if (exercise.kind !== 'self_check' && !isAnswered && !isSolved) {
      setEffortBypassed(true);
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
      data-exercise-id={exercise.id}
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
      <PracticeAnswerControls
        exercise={exercise}
        shuffledOptions={shuffledOptions}
        selectedBool={selectedBool}
        selectedOption={selectedOption}
        isAnswered={isAnswered}
        isCorrect={isCorrect}
        locale={locale}
        t={t}
        onBoolChoice={handleBoolChoice}
        onOptionChoice={handleOptionChoice}
      />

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
            externalHintsUsed={revealedHints}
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
                hintsUsed: effectiveHintsUsed,
                mode: 'practice',
                guidedTier: usedTier,
                effortBypassed: bypassed || effortBypassed,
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
              if (hasWork && !showSolution && !effortBypassed) {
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
                if (!showSolution && !effortBypassed) {
                  setEffortSatisfied(true);
                  setEffortBypassed(false);
                }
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
        <PracticeSolutionPanel
          exercise={exercise}
          effortBypassed={effortBypassed}
          revealedHints={revealedHints}
          selfRated={selfRated}
          aiSuggestedRating={aiSuggestedRating}
          rubricPrefill={rubricPrefill}
          locale={locale}
          t={t}
          onSelfRate={handleSelfRate}
        />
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
