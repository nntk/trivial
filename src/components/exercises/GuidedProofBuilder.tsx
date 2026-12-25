import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  FileText,
  Lightbulb,
  RotateCcw,
  X
} from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  GuidedProofStep,
  Locale,
  MathCard,
  PracticeExercise
} from '../../types';
import { MathText } from '../../utils/math';
import { getCardText, getCategoryStyles, getLocalizedText } from '../../utils/helpers';
import {
  computeGuidedProofOutcome,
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

export interface GuidedProofBuilderProps {
  exercise: PracticeExercise;
  cardMap: Record<string, MathCard>;
  locale: Locale;
  t: Record<string, string>;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  locked?: boolean;
  onComplete: (outcome: { correct: boolean; effectiveHintsUsed: number }) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
}

export function GuidedProofBuilder({
  exercise,
  cardMap,
  locale,
  t,
  aiConfig,
  aiContext,
  locked = false,
  onComplete,
  onAskAiExercise
}: GuidedProofBuilderProps) {
  const steps = exercise.guidedSteps || [];
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState<number>(0);
  const [stepHintsUsed, setStepHintsUsed] = useState<number>(0);
  const [selfAgainCount, setSelfAgainCount] = useState<number>(0);
  const [showStepHint, setShowStepHint] = useState<boolean>(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [finished, setFinished] = useState<boolean>(false);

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

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  const currentStep: GuidedProofStep | null =
    !finished && !locked && stepIdx < steps.length ? steps[stepIdx] : null;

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
    setShowStepHint(false);
    setStepError(null);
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
        hintsUsed: stepHintsUsed,
        selfRatedAgainCount: nextAgain
      });
      onComplete(outcome);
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
      setStepError(
        currentStep.wrongFeedback
          ? getLocalizedText(currentStep.wrongFeedback, locale)
          : t.guidedWrongStep
      );
    }
  };

  const handleCheckFillTemplate = () => {
    if (!currentStep || currentStep.mechanic !== 'fill_template') return;
    const res = evaluateFillTemplate(currentStep, blankAnswers);
    setBlankStatus(res.blankResults);
    if (res.passed) {
      advanceStep();
    } else {
      playFizzle();
      setMistakes((m) => m + 1);
      const wrongBlank = currentStep.blanks.find((b) => b.id === res.firstWrongBlankId);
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
      onAskAiExercise(exercise);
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

  if (steps.length === 0) return null;

  const completedSteps = steps.filter((s) => completedStepIds.includes(s.id));

  return (
    <div className="my-3 rounded-xl bg-subtle/60 border border-line-subtle p-3.5 space-y-3">
      {/* Step Progress Rail */}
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
                {done ? <Check className="w-3 h-3" /> : <span className="font-mono text-[10px]">{idx + 1}.</span>}
                <span>{roleMeta.label}</span>
              </span>
            );
          })}
        </div>

        {finished && !locked && (
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t.markUnsolved}</span>
          </button>
        )}
      </div>

      {/* Live Growing Proof Script */}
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
            {currentStep.hint && !showStepHint && (
              <button
                type="button"
                onClick={() => {
                  setShowStepHint(true);
                  setStepHintsUsed((h) => h + 1);
                }}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-brand-text text-[11px] font-medium transition"
              >
                <Lightbulb className="w-3 h-3" />
                <span>{t.hintBtn}</span>
              </button>
            )}
          </div>

          {showStepHint && currentStep.hint && (
            <div className="rounded-xl bg-brand/10 border border-brand/30 px-3 py-2 text-xs text-ink animate-pop flex items-start gap-2">
              <Lightbulb className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
              <div className="min-w-0">
                <MathText content={getLocalizedText(currentStep.hint, locale)} />
              </div>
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

          {/* MECHANIC 2: fill_template (Token Bank OR Freeform) */}
          {currentStep.mechanic === 'fill_template' && (
            <GuidedStepFillTemplate
              step={currentStep}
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
    </div>
  );
}
