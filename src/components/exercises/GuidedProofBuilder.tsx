import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Lightbulb, X } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  GuidedProofStep,
  GuidedProofTier,
  Locale,
  MathCard,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence,
  StagedProofCritique
} from '../../types';
import { MathText } from '../../utils/math';
import { getCardText, getCategoryStyles, getLocalizedText } from '../../utils/helpers';
import {
  computeGuidedProofOutcome,
  computeRecommendedGuidedTier,
  evaluateChoiceStep,
  evaluateFillTemplate,
  evaluateSelectBlocks,
  splitTemplateSegments
} from '../../utils/guidedProof';
import { evaluateGuidedStepWithAi, isAiConfigured } from '../../utils/aiTutor';
import { deterministicShuffle } from '../../utils/shuffle';
import { playDiscovery, playFizzle, playPhaseAdvance, playSlotClick } from '../../utils/sfx';
import { getRoleMeta } from './guided/guidedHelpers';
import { GuidedStepFillTemplate } from './guided/GuidedStepFillTemplate';
import { GuidedStepFreeform } from './guided/GuidedStepFreeform';
import { GuidedBlankPagePanel } from './guided/GuidedBlankPagePanel';
import { GuidedStepRail } from './guided/GuidedStepRail';
import type { ProofRubricPrefill } from './ProofRubricPanel';
import type { UiTextMap } from '../../i18n';

export interface GuidedProofBuilderProps {
  exercise: PracticeExercise;
  cardMap: Record<string, MathCard>;
  locale: Locale;
  t: UiTextMap;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  locked?: boolean;
  examMode?: boolean;
  hideReferenceCopy?: boolean;
  externalHintsUsed?: number;
  initialTier?: GuidedProofTier;
  onTierChange?: (tier: GuidedProofTier) => void;
  onBlankWorkChange?: (hasWork: boolean) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
  onComplete: (outcome: {
    correct: boolean;
    effectiveHintsUsed: number;
    guidedTier?: GuidedProofTier;
    effortBypassed?: boolean;
    confidence?: SelfCheckConfidence;
    misconceptionTags?: MisconceptionTag[];
  }) => void;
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

export function GuidedProofBuilder({
  exercise,
  cardMap,
  locale,
  t,
  aiConfig,
  aiContext,
  locked = false,
  examMode = false,
  hideReferenceCopy = false,
  externalHintsUsed = 0,
  initialTier = 'scaffolded',
  onTierChange,
  onBlankWorkChange,
  onRecordMisconception,
  onComplete,
  onAskAiExercise,
  stagedCritique = null,
  onAcknowledgeStagedCritique,
  onDraftSnapshotChange
}: GuidedProofBuilderProps) {
  const steps = useMemo(() => exercise.guidedSteps || [], [exercise.guidedSteps]);
  const [tier, setTier] = useState<GuidedProofTier>(initialTier);
  const [escalatedBadge, setEscalatedBadge] = useState<GuidedProofTier | null>(null);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState<number>(0);
  const [stepHintsUsed, setStepHintsUsed] = useState<number>(0);
  const [selfAgainCount, setSelfAgainCount] = useState<number>(0);
  const [stepHintLevel, setStepHintLevel] = useState<number>(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [finished, setFinished] = useState<boolean>(false);

  // Blank Page tier state
  const [blankUnlocked, setBlankUnlocked] = useState<boolean>(false);
  const [blankBypassed, setBlankBypassed] = useState<boolean>(false);
  const [blankSubmittedRating, setBlankSubmittedRating] = useState<SelfCheckConfidence | null>(null);
  const [blankChecklistDone, setBlankChecklistDone] = useState<string[]>([]);
  const [blankHintsShown, setBlankHintsShown] = useState<number>(0);
  const [blankRubricPrefill, setBlankRubricPrefill] = useState<ProofRubricPrefill | null>(null);
  const [blankInjectedDraft, setBlankInjectedDraft] = useState<{ text: string; nonce: number } | null>(null);

  // Per-mechanic transient state
  const [selectedBlocks, setSelectedBlocks] = useState<string[]>([]);
  const [blankAnswers, setBlankAnswers] = useState<Record<string, string>>({});
  const [activeBlankId, setActiveBlankId] = useState<string | null>(null);
  const [blankStatus, setBlankStatus] = useState<Record<string, boolean>>({});
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);

  // Freeform step state
  const [freeformDraft, setFreeformDraft] = useState<string>('');
  const [freeformComparing, setFreeformComparing] = useState<boolean>(false);
  const [freeformAiChecking, setFreeformAiChecking] = useState<boolean>(false);
  const [freeformAiFeedback, setFreeformAiFeedback] = useState<{
    passed: boolean;
    feedback: string;
  } | null>(null);

  const aiAbortRef = useRef<AbortController | null>(null);
  const stepIdxRef = useRef<number>(stepIdx);
  stepIdxRef.current = stepIdx;

  const finishedRef = useRef<boolean>(false);
  finishedRef.current = finished;

  useEffect(() => {
    // Keep completed proof script visible when auto-escalation updates `initialTier` right after solve
    if (!finishedRef.current) {
      setTier(initialTier);
    }
  }, [initialTier, exercise.id]);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  const currentStep: GuidedProofStep | null =
    !finished && !locked && stepIdx < steps.length ? steps[stepIdx] : null;

  const currentStepHints = useMemo(() => {
    if (!currentStep) return [];
    if (currentStep.stepHints && currentStep.stepHints.length > 0) {
      return currentStep.stepHints;
    }
    return currentStep.hint ? [currentStep.hint] : [];
  }, [currentStep]);

  const effectiveFillStep = useMemo(() => {
    if (!currentStep || currentStep.mechanic !== 'fill_template') return null;
    // In Faded mode, promote token-click steps to typed freeform recall when acceptedExpressions exist
    if (
      tier === 'faded' &&
      currentStep.inputMode === 'tokens' &&
      currentStep.blanks.every((b) => (b.acceptedExpressions?.length ?? 0) > 0)
    ) {
      return { ...currentStep, inputMode: 'freeform' as const };
    }
    return currentStep;
  }, [currentStep, tier]);

  const resetStepInputs = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setFreeformAiChecking(false);
    setSelectedBlocks([]);
    setBlankAnswers({});
    setActiveBlankId(null);
    setBlankStatus({});
    setSelectedChoiceId(null);
    setFreeformDraft('');
    setFreeformComparing(false);
    setFreeformAiFeedback(null);
    setStepHintLevel(0);
    setStepError(null);
  };

  const handleSelectTier = (nextTier: GuidedProofTier) => {
    if (nextTier === tier) return;
    setTier(nextTier);
    setEscalatedBadge(null);
    onTierChange?.(nextTier);
    setStepIdx(0);
    setCompletedStepIds([]);
    setMistakes(0);
    setStepHintsUsed(0);
    setSelfAgainCount(0);
    setFinished(false);
    setBlankUnlocked(false);
    setBlankBypassed(false);
    setBlankSubmittedRating(null);
    setBlankChecklistDone([]);
    setBlankHintsShown(0);
    setBlankRubricPrefill(null);
    setBlankInjectedDraft(null);
    resetStepInputs();
  };

  const advanceStep = (extraAgain = 0) => {
    if (!currentStep || locked) return;
    const nextCompleted = [...completedStepIds, currentStep.id];
    setCompletedStepIds(nextCompleted);
    const nextAgain = selfAgainCount + extraAgain;
    if (extraAgain > 0) setSelfAgainCount(nextAgain);

    if (stepIdx + 1 >= steps.length) {
      setFinished(true);
      resetStepInputs();
      playDiscovery();
      const outcome = computeGuidedProofOutcome({
        totalSteps: steps.length,
        mistakes,
        hintsUsed: stepHintsUsed + externalHintsUsed,
        selfRatedAgainCount: nextAgain
      });
      const recommended = computeRecommendedGuidedTier({
        currentTier: tier,
        correct: outcome.correct,
        effectiveHintsUsed: outcome.effectiveHintsUsed
      });
      if (recommended !== tier) {
        setEscalatedBadge(recommended);
        onTierChange?.(recommended);
      }
      onComplete({ ...outcome, guidedTier: tier });
    } else {
      playPhaseAdvance();
      setStepIdx((i) => i + 1);
      resetStepInputs();
    }
  };

  const handleRestart = () => {
    if (locked) return;
    setStepIdx(0);
    setCompletedStepIds([]);
    setMistakes(0);
    setStepHintsUsed(0);
    setSelfAgainCount(0);
    setFinished(false);
    setEscalatedBadge(null);
    setBlankUnlocked(false);
    setBlankBypassed(false);
    setBlankSubmittedRating(null);
    setBlankChecklistDone([]);
    setBlankHintsShown(0);
    setBlankRubricPrefill(null);
    setBlankInjectedDraft(null);
    resetStepInputs();
  };

  const handleCheckSelectBlocks = () => {
    if (!currentStep || currentStep.mechanic !== 'select_blocks') return;
    const res = evaluateSelectBlocks(currentStep, selectedBlocks);
    if (res.passed) {
      advanceStep();
    } else {
      playFizzle();
      setMistakes((m) => m + 1);
      if (currentStep.misconceptionTag) {
        onRecordMisconception?.(currentStep.misconceptionTag, exercise.id);
      }
      setStepError(
        currentStep.wrongFeedback
          ? getLocalizedText(currentStep.wrongFeedback, locale)
          : t.guidedWrongStep
      );
    }
  };

  const handleCheckFillTemplate = () => {
    if (!effectiveFillStep) return;
    const res = evaluateFillTemplate(effectiveFillStep, blankAnswers);
    setBlankStatus(res.blankResults);
    if (res.passed) {
      advanceStep();
    } else {
      playFizzle();
      setMistakes((m) => m + 1);
      const wrongBlank = effectiveFillStep.blanks.find((b) => b.id === res.firstWrongBlankId);
      const tag = wrongBlank?.misconceptionTag || effectiveFillStep.misconceptionTag;
      if (tag) {
        onRecordMisconception?.(tag, exercise.id);
      }
      setStepError(
        wrongBlank?.wrongFeedback
          ? getLocalizedText(wrongBlank.wrongFeedback, locale)
          : t.guidedWrongStep
      );
    }
  };

  const handlePickChoice = (optId: string) => {
    if (!currentStep || currentStep.mechanic !== 'choice') return;
    setSelectedChoiceId(optId);
    const res = evaluateChoiceStep(currentStep, optId);
    if (res.passed) {
      advanceStep();
    } else {
      playFizzle();
      setMistakes((m) => m + 1);
      const tag = res.selectedOption?.misconceptionTag || currentStep.misconceptionTag;
      if (tag) {
        onRecordMisconception?.(tag, exercise.id);
      }
      setStepError(
        res.selectedOption?.feedback
          ? getLocalizedText(res.selectedOption.feedback, locale)
          : t.guidedWrongStep
      );
    }
  };

  const handleAiCheckFreeformStep = async () => {
    if (locked || !currentStep || currentStep.mechanic !== 'freeform_step' || !freeformDraft.trim()) return;
    if (!isAiConfigured(aiConfig)) {
      const stepLines = [
        `Check my freeform step in the guided proof "${getLocalizedText(exercise.title, locale)}".`,
        `Step prompt: ${getLocalizedText(currentStep.prompt, locale)}`,
        currentStep.goal ? `Current goal: ${getLocalizedText(currentStep.goal, locale)}` : '',
        `My attempt:\n"""\n${freeformDraft.trim()}\n"""`,
        'Tell me concisely what is sound, whether any hypothesis or quantifier detail is missing, and one micro-step forward.'
      ].filter(Boolean);
      onAskAiExercise(exercise, stepLines.join('\n'));
      return;
    }
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const requestStepIdx = stepIdx;
    setFreeformAiChecking(true);
    setStepError(null);
    try {
      const res = await evaluateGuidedStepWithAi(
        aiConfig,
        aiContext,
        exercise,
        getLocalizedText(currentStep.prompt, locale),
        getLocalizedText(currentStep.canonicalProofLine, locale),
        freeformDraft,
        undefined,
        controller.signal
      );
      if (controller.signal.aborted || stepIdxRef.current !== requestStepIdx) return;
      setFreeformAiFeedback(res);
      setFreeformComparing(true);
    } catch (err) {
      if (controller.signal.aborted || stepIdxRef.current !== requestStepIdx) return;
      setStepError(err instanceof Error ? err.message : String(err));
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setFreeformAiChecking(false);
      }
    }
  };

  const templateSegments = useMemo(() => {
    if (!currentStep || currentStep.mechanic !== 'fill_template') return [];
    return splitTemplateSegments(getLocalizedText(currentStep.template, locale));
  }, [currentStep, locale]);

  const shuffledPoolCardIds = useMemo(() => {
    if (!currentStep || currentStep.mechanic !== 'select_blocks') return [];
    return deterministicShuffle(
      currentStep.poolCardIds,
      `gp_blocks:${exercise.id}:${currentStep.id}`
    );
  }, [currentStep, exercise.id]);

  const shuffledTokens = useMemo(() => {
    if (!currentStep || currentStep.mechanic !== 'fill_template' || !currentStep.tokens) return [];
    return deterministicShuffle(
      currentStep.tokens,
      `gp_tokens:${exercise.id}:${currentStep.id}`
    );
  }, [currentStep, exercise.id]);

  const shuffledChoiceOptions = useMemo(() => {
    if (!currentStep || currentStep.mechanic !== 'choice') return [];
    return deterministicShuffle(
      currentStep.options,
      `gp_choice:${exercise.id}:${currentStep.id}`
    );
  }, [currentStep, exercise.id]);

  const handleCancelAiCheck = () => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    setFreeformAiChecking(false);
  };

  // Accumulated Given facts + current Goal for the live proof state panel
  const accumulatedGivens = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i <= Math.min(stepIdx, steps.length - 1); i++) {
      const gList = steps[i].given || [];
      for (const g of gList) {
        const txt = getLocalizedText(g, locale);
        if (!out.includes(txt)) out.push(txt);
      }
    }
    return out;
  }, [steps, stepIdx, locale]);

  if (steps.length === 0) return null;

  const completedSteps = steps.filter((s) => completedStepIds.includes(s.id));

  const activeGoalText = currentStep?.goal ? getLocalizedText(currentStep.goal, locale) : null;

  const tierLabels: Array<{ id: GuidedProofTier; label: string }> = [
    { id: 'scaffolded', label: t.guidedTierScaffolded || 'Scaffolded' },
    { id: 'faded', label: t.guidedTierFaded || 'Faded' },
    { id: 'blank_page', label: t.guidedTierBlankPage || 'Blank Page' }
  ];

  const handleBlankConfirm = (confidence: SelfCheckConfidence, missedTags: MisconceptionTag[]) => {
    if (locked || blankSubmittedRating !== null) return;
    setBlankSubmittedRating(confidence);
    setFinished(true);
    playDiscovery();
    const effectiveCorrect = confidence !== 'again';
    onComplete({
      correct: effectiveCorrect,
      effectiveHintsUsed: blankHintsShown + externalHintsUsed,
      guidedTier: 'blank_page',
      effortBypassed: blankBypassed,
      confidence,
      misconceptionTags: missedTags
    });
  };

  return (
    <div className="my-3 rounded-xl bg-subtle/60 border border-line-subtle p-3.5 space-y-3">
      {/* Faded Proof Ladder Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line-subtle">
        <div className="inline-flex items-center gap-1 bg-surface border border-line-subtle rounded-lg p-0.5">
          {tierLabels.map((tl) => {
            const active = tier === tl.id;
            return (
              <button
                key={tl.id}
                type="button"
                aria-pressed={active}
                disabled={locked}
                onClick={() => handleSelectTier(tl.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  active
                    ? 'bg-brand/15 text-brand-text border border-brand/35 shadow-sm'
                    : 'text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                {tl.label}
              </button>
            );
          })}
        </div>
        {escalatedBadge && (
          <button
            type="button"
            onClick={() => handleSelectTier(escalatedBadge)}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-success/15 text-success border border-success/35 hover:bg-success/25 transition"
          >
            ↑ {t.guidedLadderPromoted || 'Clean solve! Try'}:{' '}
            {escalatedBadge === 'faded'
              ? t.guidedTierFaded || 'Faded'
              : t.guidedTierBlankPage || 'Blank Page'}
          </button>
        )}
      </div>

      {/* BLANK PAGE TIER: Full Proof Workspace + Soft Effort Gate + Rubric/Checklist */}
      {tier === 'blank_page' && (
        <GuidedBlankPagePanel
          exercise={exercise}
          steps={steps}
          aiConfig={aiConfig}
          aiContext={aiContext}
          locale={locale}
          t={t}
          blankUnlocked={blankUnlocked}
          blankBypassed={blankBypassed}
          blankSubmittedRating={blankSubmittedRating}
          blankChecklistDone={blankChecklistDone}
          blankHintsShown={blankHintsShown}
          externalHintsUsed={externalHintsUsed}
          locked={locked}
          examMode={examMode}
          hideReferenceCopy={hideReferenceCopy}
          blankRubricPrefill={blankRubricPrefill}
          blankInjectedDraft={blankInjectedDraft}
          stagedCritique={stagedCritique}
          onAcknowledgeStagedCritique={onAcknowledgeStagedCritique}
          onDraftSnapshotChange={onDraftSnapshotChange}
          onAskAiExercise={onAskAiExercise}
          onHasWorkChange={(hasWork) => {
            onBlankWorkChange?.(hasWork);
            if (hasWork && !blankUnlocked && !blankBypassed) {
              setBlankBypassed(false);
            }
          }}
          onAiEvaluationComplete={(res) => {
            if (res.parsedCritique && res.parsedCritique.hasStructuredBlock) {
              setBlankRubricPrefill({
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
            if (res.hasStudentAttempt === false) {
              setBlankBypassed(true);
            } else if (!blankUnlocked && !blankBypassed) {
              setBlankBypassed(false);
            }
            if (!examMode) {
              setBlankUnlocked(true);
            }
          }}
          onSubmitEffortAttempt={(draft) => {
            if (draft.trim()) {
              setBlankInjectedDraft({ text: draft.trim(), nonce: Date.now() });
            }
            setBlankBypassed(false);
            setBlankUnlocked(true);
          }}
          onRequestHint={() =>
            setBlankHintsShown((n) =>
              Math.min(n + 1, Math.max(0, exercise.hints.length - externalHintsUsed))
            )
          }
          onBypassReveal={() => {
            setBlankBypassed(true);
            setBlankUnlocked(true);
          }}
          onCancelEffortGate={() => handleSelectTier('faded')}
          onToggleChecklistStep={(stepId) =>
            setBlankChecklistDone((prev) =>
              prev.includes(stepId) ? prev.filter((x) => x !== stepId) : [...prev, stepId]
            )
          }
          onBlankConfirm={handleBlankConfirm}
        />
      )}

      {/* SCAFFOLDED & FADED TIERS */}
      {tier !== 'blank_page' && (
        <>
          <GuidedStepRail
            steps={steps}
            completedStepIds={completedStepIds}
            completedSteps={completedSteps}
            accumulatedGivens={tier === 'faded' ? [] : accumulatedGivens}
            activeGoalText={tier === 'faded' ? null : activeGoalText}
            stepIdx={stepIdx}
            finished={finished}
            locked={locked}
            locale={locale}
            t={t}
            onRestart={handleRestart}
          />

      {/* Active Step Workspace */}
      {currentStep && (
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="pt-3 border-t border-line-subtle space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-ink-muted">
                {t.guidedStepLabel} {stepIdx + 1}/{steps.length} ·{' '}
                <span className="text-ink-secondary">{getRoleMeta(currentStep.role, t).label}</span>
              </div>
              <div className="text-sm sm:text-[15px] font-semibold text-ink leading-relaxed">
                <MathText content={getLocalizedText(currentStep.prompt, locale)} />
              </div>
            </div>
            {currentStepHints.length > 0 && stepHintLevel < currentStepHints.length && (
              <button
                type="button"
                onClick={() => {
                  setStepHintLevel((lvl) => Math.min(lvl + 1, currentStepHints.length));
                  setStepHintsUsed((h) => h + 1);
                }}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-brand-text text-[11px] font-medium transition"
              >
                <Lightbulb className="w-3 h-3" />
                <span>
                  {stepHintLevel === 0 ? t.hintBtn : t.nextHint} ({stepHintLevel}/
                  {currentStepHints.length})
                </span>
              </button>
            )}
          </div>

          {stepHintLevel > 0 && currentStepHints.length > 0 && (
            <div className="space-y-1.5">
              {currentStepHints.slice(0, stepHintLevel).map((h, hi) => (
                <div
                  key={hi}
                  className="rounded-xl bg-brand/10 border border-brand/30 px-3 py-2 text-xs text-ink animate-pop flex items-start gap-2"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    {currentStepHints.length > 1 && (
                      <span className="font-semibold text-brand-text mr-1.5">
                        {hi === 0
                          ? t.hintTier1 || 'Tier 1'
                          : hi === 1
                          ? t.hintTier2 || 'Tier 2'
                          : t.hintTier3 || 'Tier 3'}
                        :
                      </span>
                    )}
                    <MathText content={getLocalizedText(h, locale)} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* MECHANIC 1: select_blocks */}
          {currentStep.mechanic === 'select_blocks' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {shuffledPoolCardIds.map((cid) => {
                  const card = cardMap[cid];
                  if (!card) return null;
                  const styles = getCategoryStyles(card.category);
                  const isPicked = selectedBlocks.includes(cid);
                  return (
                    <button
                      key={cid}
                      type="button"
                      aria-pressed={isPicked}
                      onClick={() => {
                        playSlotClick(isPicked ? 'A' : 'B');
                        setStepError(null);
                        setSelectedBlocks((prev) =>
                          prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
                        );
                      }}
                      className={`text-left rounded-xl border p-2.5 transition active:scale-[0.98] ${
                        styles.bg
                      } ${
                        isPicked
                          ? 'border-amber-400 ring-2 ring-amber-400/60 shadow-md shadow-amber-500/10'
                          : `${styles.border} opacity-85 hover:opacity-100`
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${styles.badge}`}
                        >
                          {styles.icon} {card.chapterRef}
                        </span>
                        {isPicked && <Check className="w-3.5 h-3.5 text-amber-300" />}
                      </div>
                      <div className="text-xs font-bold text-slate-100">
                        <MathText content={getCardText(card, locale).title} />
                      </div>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={selectedBlocks.length === 0}
                onClick={handleCheckSelectBlocks}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-subtle disabled:text-ink-muted text-white text-xs font-semibold transition active:scale-95 inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t.guidedCheckStep}</span>
              </button>
            </div>
          )}

          {/* MECHANIC 2: fill_template (Token Bank OR Freeform; Faded promotes to freeform when supported) */}
          {effectiveFillStep && (
            <GuidedStepFillTemplate
              step={effectiveFillStep}
              templateSegments={templateSegments}
              shuffledTokens={shuffledTokens}
              blankAnswers={blankAnswers}
              blankStatus={blankStatus}
              activeBlankId={activeBlankId}
              locale={locale}
              t={t}
              onChangeBlankAnswers={setBlankAnswers}
              onChangeBlankStatus={setBlankStatus}
              onSetActiveBlankId={setActiveBlankId}
              onClearError={() => setStepError(null)}
              onCheck={handleCheckFillTemplate}
            />
          )}

          {/* MECHANIC 3: freeform_step (Active Recall Before Reveal) */}
          {currentStep.mechanic === 'freeform_step' && (
            <GuidedStepFreeform
              exercise={exercise}
              step={currentStep}
              freeformDraft={freeformDraft}
              freeformComparing={freeformComparing}
              freeformAiChecking={freeformAiChecking}
              freeformAiFeedback={freeformAiFeedback}
              hideReferenceCopy={hideReferenceCopy}
              locale={locale}
              t={t}
              onChangeDraft={setFreeformDraft}
              onStartCompare={() => setFreeformComparing(true)}
              onAiCheck={() => void handleAiCheckFreeformStep()}
              onCancelAiCheck={handleCancelAiCheck}
              onAdvance={advanceStep}
              onAskAiExercise={onAskAiExercise}
            />
          )}

          {/* MECHANIC 4: choice */}
          {currentStep.mechanic === 'choice' && (
            <div className="space-y-1.5">
              {shuffledChoiceOptions.map((opt) => {
                const picked = selectedChoiceId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePickChoice(opt.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl border text-xs sm:text-sm transition active:scale-[0.99] ${
                      picked
                        ? 'bg-rose-950/45 border-rose-500/60 text-rose-100'
                        : 'bg-slate-950/80 hover:bg-slate-800 border-slate-800 hover:border-amber-400/50 text-slate-200'
                    }`}
                  >
                    <MathText content={getLocalizedText(opt.text, locale)} />
                  </button>
                );
              })}
            </div>
          )}

          {/* Step Error Feedback */}
          {stepError && (
            <div role="alert" className="animate-shake rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-xs text-danger flex items-center gap-1.5">
              <X className="w-3.5 h-3.5 shrink-0" />
              <div className="min-w-0">
                <MathText content={stepError} />
              </div>
            </div>
          )}
        </motion.div>
      )}
        </>
      )}
    </div>
  );
}
