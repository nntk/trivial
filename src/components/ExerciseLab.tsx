import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  LayoutList,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  X
} from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  CardRecallRecord,
  CourseData,
  ExerciseDifficulty,
  ExerciseKind,
  ExerciseMasteryRecord,
  LeanVerification,
  Locale,
  MasteryLevel,
  MathCard,
  PracticeExercise,
  SelfCheckConfidence
} from '../types';
import { MathText } from '../utils/math';
import { getCardText, getLocalizedText } from '../utils/helpers';
import { deterministicShuffle } from '../utils/shuffle';
import {
  computeWeightedExamScore,
  getDueExercises,
  getExerciseExamPoints,
  getMasteryLevel,
  getUnlockedStageIds,
  isExerciseDue,
  isExerciseMistake
} from '../utils/mastery';
const LeanReceiptModal = lazy(() =>
  import('./exercises/LeanReceiptModal').then((m) => ({ default: m.LeanReceiptModal }))
);
const ProofWorkspace = lazy(() =>
  import('./exercises/ProofWorkspace').then((m) => ({ default: m.ProofWorkspace }))
);
const GuidedProofBuilder = lazy(() =>
  import('./exercises/GuidedProofBuilder').then((m) => ({ default: m.GuidedProofBuilder }))
);
const FlashcardSprint = lazy(() =>
  import('./exercises/FlashcardSprint').then((m) => ({ default: m.FlashcardSprint }))
);
const CounterexampleLab = lazy(() =>
  import('./exercises/CounterexampleLab').then((m) => ({ default: m.CounterexampleLab }))
);
import { useWakeLock } from '../utils/pwa';

const PRACTICE_PAGE_SIZE = 15;

function ExerciseSubFallback() {
  return (
    <div className="flex items-center justify-center py-6 text-xs text-ink-muted">
      <div className="w-4 h-4 rounded-full border-2 border-line border-t-brand animate-spin" />
    </div>
  );
}

export interface ExerciseAttemptPayload {
  exercise: PracticeExercise;
  correct: boolean;
  hintsUsed: number;
  mode: 'practice' | 'exam' | 'mastery';
  confidence?: SelfCheckConfidence;
}

export interface ExerciseLabProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedSet: Set<string>;
  solvedExerciseIds: Set<string>;
  solvedCounterexampleKeys: Set<string>;
  masteryMap: Record<string, ExerciseMasteryRecord>;
  cardRecall: Record<string, CardRecallRecord>;
  sandboxMode: boolean;
  locale: Locale;
  t: Record<string, string>;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  navSignal?: {
    subMode?: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam';
    stageId?: string;
    onlyDue?: boolean;
    nonce: number;
  } | null;
  resetEpoch?: number;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number | void;
  onRecordExamBatch: (
    attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
    mode: 'mock' | 'mastery',
    preRecordedXp?: number
  ) => void;
  onUpdateLatestExamHistory: (
    questions: PracticeExercise[],
    correctById: Record<string, boolean>,
    extraXp?: number
  ) => void;
  onRecordCardRecall: (cardId: string, rating: SelfCheckConfidence) => void;
  onSolveCounterexample: (key: string, xp: number, label: string) => void;
  onInspectCard: (cardId: string) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
  onAskAiCard?: (card: MathCard, prompt: string) => void;
}

function getDifficultyDot(diff: ExerciseDifficulty) {
  switch (diff) {
    case 'warmup':
      return 'bg-emerald-400';
    case 'standard':
      return 'bg-amber-400';
    case 'exam':
      return 'bg-rose-400';
  }
}

function getDifficultyLabel(diff: ExerciseDifficulty, t: Record<string, string>) {
  if (diff === 'warmup') return t.diffWarmup;
  if (diff === 'standard') return t.diffStandard;
  return t.diffExam;
}

function getKindLabel(kind: ExerciseKind, t: Record<string, string>) {
  if (kind === 'true_false') return t.kindTrueFalse;
  if (kind === 'multiple_choice') return t.kindMultipleChoice;
  if (kind === 'guided_proof') return t.kindGuidedProof;
  return t.kindSelfCheck;
}

function getMasteryBadgeMeta(level: MasteryLevel, t: Record<string, string>) {
  switch (level) {
    case 'mastered':
      return {
        label: t.masteryMastered,
        dot: 'bg-amber-400',
        cls: 'bg-brand/10 text-brand-text border-brand/30'
      };
    case 'proficient':
      return {
        label: t.masteryProficient,
        dot: 'bg-emerald-400',
        cls: 'bg-success/10 text-success border-success/30'
      };
    case 'familiar':
      return {
        label: t.masteryFamiliar,
        dot: 'bg-sky-400',
        cls: 'bg-axiom/10 text-axiom border-axiom/30'
      };
    case 'attempted':
      return {
        label: t.masteryAttempted,
        dot: 'bg-rose-400',
        cls: 'bg-danger/10 text-danger border-danger/30'
      };
    default:
      return {
        label: t.masteryNotStarted,
        dot: 'bg-line-strong',
        cls: 'bg-subtle text-ink-muted border-line-subtle'
      };
  }
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface PracticeCardProps {
  exercise: PracticeExercise;
  stageLabel: string;
  cardMap: Record<string, MathCard>;
  isSolved: boolean;
  masteryRecord?: ExerciseMasteryRecord;
  resetEpoch?: number;
  locale: Locale;
  t: Record<string, string>;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number | void;
  onInspectCard: (cardId: string) => void;
  onInspectLean: (receipt: LeanVerification) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
}

const PracticeCard = memo(function PracticeCard({
  exercise,
  stageLabel,
  cardMap,
  isSolved,
  masteryRecord,
  resetEpoch = 0,
  locale,
  t,
  aiConfig,
  aiContext,
  onRecordAttempt,
  onInspectCard,
  onInspectLean,
  onAskAiExercise
}: PracticeCardProps) {
  const [selectedBool, setSelectedBool] = useState<boolean | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selfRated, setSelfRated] = useState<SelfCheckConfidence | null>(null);
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [aiSuggestedRating, setAiSuggestedRating] = useState<SelfCheckConfidence | null>(null);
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
      setAiSuggestedRating(null);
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
      setAiSuggestedRating(null);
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
    setSelectedBool(val);
    setShowSolution(true);
    onRecordAttempt({
      exercise,
      correct: val === exercise.correctBool,
      hintsUsed: revealedHints,
      mode: 'practice'
    });
  };

  const handleOptionChoice = (optId: string) => {
    if (isAnswered) return;
    setSelectedOption(optId);
    setShowSolution(true);
    onRecordAttempt({
      exercise,
      correct: optId === exercise.correctOptionId,
      hintsUsed: revealedHints,
      mode: 'practice'
    });
  };

  const handleSelfRate = (confidence: SelfCheckConfidence) => {
    if (selfRated !== null) return;
    setSelfRated(confidence);
    onRecordAttempt({
      exercise,
      correct: confidence !== 'again',
      hintsUsed: revealedHints,
      mode: 'practice',
      confidence
    });
  };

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

      {/* Progressive Hints */}
      {revealedHints > 0 && (
        <div className="space-y-2 mb-3.5">
          {exercise.hints.slice(0, revealedHints).map((h, idx) => (
            <div
              key={idx}
              className="text-sm text-ink bg-amber-950/25 border border-brand/30 rounded-xl px-3.5 py-2.5 leading-relaxed flex items-start gap-2"
            >
              <Lightbulb className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold text-brand-text mr-1.5">#{idx + 1}</span>
                <MathText content={getLocalizedText(h, locale)} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Guided Multi-Step Proof Builder */}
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
            onAskAiExercise={onAskAiExercise}
            onComplete={({ correct, effectiveHintsUsed }) => {
              setShowSolution(true);
              onRecordAttempt({
                exercise,
                correct,
                hintsUsed: revealedHints + effectiveHintsUsed,
                mode: 'practice'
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
            onAskAiExercise={onAskAiExercise}
            onAiEvaluationComplete={(res) => {
              setAiSuggestedRating(res.suggestedRating);
              setShowSolution(true);
            }}
          />
        </Suspense>
      )}

      {/* Action Bar: Hint + Solution Toggle + Ask AI */}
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
          onClick={() => setShowSolution((s) => !s)}
          className="px-3 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5"
        >
          {showSolution ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{showSolution ? t.hideSolution : t.showSolution}</span>
        </button>
        <button
          type="button"
          onClick={() => onAskAiExercise(exercise)}
          className="ml-auto px-2.5 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5 text-axiom" />
          <span>{t.askAiBtn}</span>
        </button>
      </div>

      {/* Solution Panel + Anki/Khan 3-Button Self-Check Rating */}
      {showSolution && (
        <div className="mt-3.5 p-4 rounded-xl bg-emerald-950/35 border border-emerald-400/40 space-y-3 animate-pop">
          <div className="text-xs uppercase tracking-wider font-bold text-emerald-300">
            {t.solutionTitle}
          </div>
          <div className="text-sm sm:text-[15px] text-slate-100 leading-relaxed">
            <MathText content={getLocalizedText(exercise.solution, locale)} />
          </div>
          {exercise.kind === 'self_check' && (
            <div className="pt-2.5 border-t border-emerald-500/25 space-y-2">
              <div className="text-xs text-slate-300">{t.selfRatePrompt}</div>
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
                  disabled={selfRated !== null}
                  onClick={() => handleSelfRate('easy')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    selfRated === 'easy'
                      ? 'ring-2 ring-emerald-400 bg-emerald-600/40 text-emerald-100 border-emerald-400'
                      : selfRated !== null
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

export function ExerciseLab({
  course,
  cardMap,
  unlockedSet,
  solvedExerciseIds,
  solvedCounterexampleKeys,
  masteryMap,
  cardRecall,
  sandboxMode,
  locale,
  t,
  aiConfig,
  aiContext,
  navSignal,
  resetEpoch = 0,
  onRecordAttempt,
  onRecordExamBatch,
  onUpdateLatestExamHistory,
  onRecordCardRecall,
  onSolveCounterexample,
  onInspectCard,
  onAskAiExercise,
  onAskAiCard
}: ExerciseLabProps) {
  const [subMode, setSubMode] = useState<
    'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam'
  >('practice');
  const [selectedStageId, setSelectedStageId] = useState<string>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | ExerciseDifficulty>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | ExerciseKind>('ALL');
  const [onlyUnsolved, setOnlyUnsolved] = useState<boolean>(false);
  const [onlyDue, setOnlyDue] = useState<boolean>(false);
  const [onlyMistakes, setOnlyMistakes] = useState<boolean>(false);
  const [practiceSearch, setPracticeSearch] = useState<string>('');
  const [practiceLayout, setPracticeLayout] = useState<'list' | 'focus'>('list');
  const [focusIndex, setFocusIndex] = useState<number>(0);
  const [visibleListCount, setVisibleListCount] = useState<number>(PRACTICE_PAGE_SIZE);
  const [showFilterPopover, setShowFilterPopover] = useState<boolean>(false);
  const [activeLeanReceipt, setActiveLeanReceipt] = useState<LeanVerification | null>(null);
  // Retain just-answered exercises in filtered practice lists (onlyDue / onlyUnsolved / onlyMistakes)
  // so feedback and solutions remain visible instead of unmounting immediately.
  const [sessionAnsweredIds, setSessionAnsweredIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!showFilterPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setShowFilterPopover(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showFilterPopover]);

  const activeFilterCount =
    (difficultyFilter !== 'ALL' ? 1 : 0) +
    (kindFilter !== 'ALL' ? 1 : 0) +
    (onlyDue ? 1 : 0) +
    (onlyMistakes ? 1 : 0) +
    (onlyUnsolved ? 1 : 0);

  const clearPracticeFilters = () => {
    setDifficultyFilter('ALL');
    setKindFilter('ALL');
    setOnlyDue(false);
    setOnlyMistakes(false);
    setOnlyUnsolved(false);
  };

  // Shared Exam / Mastery Challenge state
  const [examLength, setExamLength] = useState<number>(4);
  const [examMix, setExamMix] = useState<'balanced' | 'exam_only'>('balanced');
  const [examTimerMin, setExamTimerMin] = useState<number>(15);
  const [examModeKind, setExamModeKind] = useState<'mock' | 'mastery'>('mock');
  const [examQuestions, setExamQuestions] = useState<PracticeExercise[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<string, boolean | string>>({});
  const [examSelfGrades, setExamSelfGrades] = useState<Record<string, boolean>>({});
  const [examSubmitted, setExamSubmitted] = useState<boolean>(false);
  const [examSessionNonce, setExamSessionNonce] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [examTimerArmed, setExamTimerArmed] = useState<boolean>(false);
  const examPreRecordedXpRef = useRef<number>(0);

  // Keep screen awake during active timed Mock Exams / Mastery Challenges
  useWakeLock((subMode === 'exam' || subMode === 'mastery') && examQuestions.length > 0 && !examSubmitted);

  // Reset course-local state when switching courses
  useEffect(() => {
    setSelectedStageId('ALL');
    setDifficultyFilter('ALL');
    setKindFilter('ALL');
    setOnlyUnsolved(false);
    setOnlyDue(false);
    setOnlyMistakes(false);
    setPracticeSearch('');
    setFocusIndex(0);
    setActiveLeanReceipt(null);
    setSessionAnsweredIds(new Set());
    setExamQuestions([]);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    setSecondsLeft(0);
    setExamTimerArmed(false);
    examPreRecordedXpRef.current = 0;
  }, [course.courseId]);

  useEffect(() => {
    setSessionAnsweredIds(new Set());
  }, [
    selectedStageId,
    difficultyFilter,
    kindFilter,
    onlyUnsolved,
    onlyDue,
    onlyMistakes,
    practiceSearch,
    navSignal?.nonce,
    resetEpoch
  ]);

  const handlePracticeRecordAttempt = (payload: ExerciseAttemptPayload): number | void => {
    setSessionAnsweredIds((prev) => {
      if (prev.has(payload.exercise.id)) return prev;
      const next = new Set(prev);
      next.add(payload.exercise.id);
      return next;
    });
    return onRecordAttempt(payload);
  };

  const stageById = useMemo(() => {
    const map: Record<string, (typeof course.chapterStages)[number]> = {};
    course.chapterStages.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [course]);

  const unlockedStageIds = useMemo(
    () => getUnlockedStageIds(course, unlockedSet, sandboxMode),
    [course, unlockedSet, sandboxMode]
  );

  const exerciseCountByStage = useMemo(() => {
    const counts: Record<string, number> = {};
    course.exercises.forEach((ex) => {
      counts[ex.stageId] = (counts[ex.stageId] || 0) + 1;
    });
    return counts;
  }, [course.exercises]);

  const unlockedExercises = useMemo(
    () => course.exercises.filter((ex) => unlockedStageIds.has(ex.stageId)),
    [course.exercises, unlockedStageIds]
  );

  const dueExercises = useMemo(
    () => getDueExercises(course, unlockedStageIds, masteryMap),
    [course, unlockedStageIds, masteryMap]
  );

  // React to navigation signals from Dashboard / Header (reset stale filters cleanly)
  useEffect(() => {
    if (!navSignal) return;
    if (navSignal.subMode) setSubMode(navSignal.subMode);
    if (navSignal.stageId) setSelectedStageId(navSignal.stageId);
    else if (navSignal.subMode === 'practice') setSelectedStageId('ALL');
    setOnlyDue(Boolean(navSignal.onlyDue));
    setOnlyUnsolved(false);
    setOnlyMistakes(false);
    setPracticeSearch('');
    setFocusIndex(0);
    setDifficultyFilter('ALL');
    setKindFilter('ALL');
    if (navSignal.subMode === 'mastery' || navSignal.subMode === 'exam') {
      setExamQuestions([]);
      setExamAnswers({});
      setExamSelfGrades({});
      setExamSubmitted(false);
      setExamTimerArmed(false);
      setSecondsLeft(0);
      examEndsAtRef.current = null;
    }
  }, [navSignal?.nonce]);

  // Keep latest submitChallengeOrExam in a ref so the auto-submit effect never closes over stale state
  const submitExamRef = useRef<() => void>(() => {});
  const examEndsAtRef = useRef<number | null>(null);

  // Wall-clock countdown interval for active mock exam (immune to background-tab timer throttling)
  const examTimerRunning =
    subMode === 'exam' && examQuestions.length > 0 && !examSubmitted && examTimerArmed;
  useEffect(() => {
    if (!examTimerRunning) return;
    const syncRemaining = () => {
      const endsAt = examEndsAtRef.current;
      if (endsAt === null) return;
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    syncRemaining();
    const id = window.setInterval(syncRemaining, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [examTimerRunning]);

  // Auto-submit when timer hits 00:00
  useEffect(() => {
    if (examTimerRunning && secondsLeft <= 0) {
      submitExamRef.current();
    }
  }, [examTimerRunning, secondsLeft]);

  const mistakeExercises = useMemo(
    () =>
      unlockedExercises.filter((ex) => isExerciseMistake(masteryMap[ex.id])),
    [unlockedExercises, masteryMap]
  );

  const filteredExercises = useMemo(() => {
    const q = practiceSearch.trim().toLowerCase();
    return course.exercises.filter((ex) => {
      if (selectedStageId !== 'ALL' && ex.stageId !== selectedStageId) return false;
      if (selectedStageId === 'ALL' && !unlockedStageIds.has(ex.stageId)) return false;
      if (difficultyFilter !== 'ALL' && ex.difficulty !== difficultyFilter) return false;
      if (kindFilter !== 'ALL' && ex.kind !== kindFilter) return false;
      const keepAnswered = sessionAnsweredIds.has(ex.id);
      if (onlyUnsolved && !keepAnswered && solvedExerciseIds.has(ex.id)) return false;
      if (onlyDue && !keepAnswered && !isExerciseDue(masteryMap[ex.id])) return false;
      if (onlyMistakes && !keepAnswered && !isExerciseMistake(masteryMap[ex.id])) return false;
      if (q) {
        const title = getLocalizedText(ex.title, locale).toLowerCase();
        const prompt = getLocalizedText(ex.prompt, locale).toLowerCase();
        const st = stageById[ex.stageId];
        const stTitle = st ? getLocalizedText(st.shortTitle, locale).toLowerCase() : '';
        if (!title.includes(q) && !prompt.includes(q) && !stTitle.includes(q)) return false;
      }
      return true;
    });
  }, [
    course.exercises,
    selectedStageId,
    unlockedStageIds,
    difficultyFilter,
    kindFilter,
    onlyUnsolved,
    onlyDue,
    onlyMistakes,
    practiceSearch,
    locale,
    stageById,
    solvedExerciseIds,
    masteryMap,
    sessionAnsweredIds
  ]);

  const clampedFocusIndex = Math.min(
    focusIndex,
    Math.max(0, filteredExercises.length - 1)
  );

  useEffect(() => {
    setFocusIndex(0);
    setVisibleListCount(PRACTICE_PAGE_SIZE);
  }, [selectedStageId, difficultyFilter, kindFilter, onlyUnsolved, onlyDue, onlyMistakes, practiceSearch]);

  // ArrowLeft / ArrowRight navigation in Focus (1-at-a-time) mode
  useEffect(() => {
    if (subMode !== 'practice' || practiceLayout !== 'focus' || filteredExercises.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') {
        setFocusIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setFocusIndex((i) => Math.min(filteredExercises.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subMode, practiceLayout, filteredExercises.length]);

  const selectedStageLocked =
    selectedStageId !== 'ALL' && !unlockedStageIds.has(selectedStageId);

  const startMockExam = () => {
    const pool =
      examMix === 'exam_only'
        ? unlockedExercises.filter((e) => e.difficulty === 'exam')
        : unlockedExercises;
    const source = pool.length > 0 ? pool : unlockedExercises;
    if (source.length === 0) return;

    let picked: PracticeExercise[];
    if (examMix === 'balanced') {
      // Prioritize unlocked chapters evenly (round-robin by chapter, weak/due exercises first)
      const pickStratified = (bucket: PracticeExercise[]): PracticeExercise[] => {
        const byStage = new Map<string, PracticeExercise[]>();
        for (const ex of shuffleArray(bucket)) {
          const list = byStage.get(ex.stageId) || [];
          list.push(ex);
          byStage.set(ex.stageId, list);
        }
        const queues = shuffleArray(Array.from(byStage.values())).map((list) =>
          list.sort((a, b) => {
            const da = isExerciseDue(masteryMap[a.id]) ? 0 : 1;
            const db = isExerciseDue(masteryMap[b.id]) ? 0 : 1;
            return da - db;
          })
        );
        const out: PracticeExercise[] = [];
        let cursor = 0;
        while (queues.some((q) => q.length > 0)) {
          const q = queues[cursor % queues.length];
          if (q.length > 0) out.push(q.shift()!);
          cursor += 1;
        }
        return out;
      };
      const byDiff: Record<ExerciseDifficulty, PracticeExercise[]> = {
        warmup: pickStratified(source.filter((e) => e.difficulty === 'warmup')),
        standard: pickStratified(source.filter((e) => e.difficulty === 'standard')),
        exam: pickStratified(source.filter((e) => e.difficulty === 'exam'))
      };
      const targetLen = Math.min(examLength, source.length);
      // Avoid warmup-heavy short exams: order exam -> standard -> warmup so a 4-question exam gets 2 exam, 1 standard, 1 warmup
      const order: ExerciseDifficulty[] = ['exam', 'standard', 'warmup'];
      const out: PracticeExercise[] = [];
      let cursor = 0;
      while (out.length < targetLen) {
        const bucket = byDiff[order[cursor % order.length]];
        if (bucket.length > 0) {
          out.push(bucket.shift()!);
        }
        cursor += 1;
        if (cursor > source.length * 4) break;
      }
      picked = out;
    } else {
      picked = shuffleArray(source).slice(0, examLength);
    }

    setExamModeKind('mock');
    setExamSessionNonce((n) => n + 1);
    examPreRecordedXpRef.current = 0;
    setExamQuestions(picked);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    const durationSec = examTimerMin * 60;
    setSecondsLeft(durationSec);
    examEndsAtRef.current = durationSec > 0 ? Date.now() + durationSec * 1000 : null;
    setExamTimerArmed(examTimerMin > 0);
  };

  const startMasteryChallenge = () => {
    if (unlockedExercises.length === 0) return;
    // Priority: Due -> Attempted -> Proficient (can reach Mastered!) -> Familiar -> Untried
    const dueIds = new Set(dueExercises.map((e) => e.id));
    const bucketDue = shuffleArray(unlockedExercises.filter((e) => dueIds.has(e.id)));
    const bucketProficient = shuffleArray(
      unlockedExercises.filter(
        (e) => !dueIds.has(e.id) && getMasteryLevel(masteryMap[e.id], solvedExerciseIds.has(e.id)) === 'proficient'
      )
    );
    const bucketFamiliar = shuffleArray(
      unlockedExercises.filter(
        (e) => !dueIds.has(e.id) && getMasteryLevel(masteryMap[e.id], solvedExerciseIds.has(e.id)) === 'familiar'
      )
    );
    const bucketOther = shuffleArray(
      unlockedExercises.filter((e) => {
        if (dueIds.has(e.id)) return false;
        const lvl = getMasteryLevel(masteryMap[e.id], solvedExerciseIds.has(e.id));
        return lvl === 'not_started' || lvl === 'mastered';
      })
    );

    const picked = [...bucketDue, ...bucketProficient, ...bucketFamiliar, ...bucketOther].slice(
      0,
      Math.min(6, unlockedExercises.length)
    );
    setExamModeKind('mastery');
    setExamSessionNonce((n) => n + 1);
    examPreRecordedXpRef.current = 0;
    setExamQuestions(picked);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    setSecondsLeft(0);
    examEndsAtRef.current = null;
    setExamTimerArmed(false);
  };

  const submitChallengeOrExam = () => {
    if (examSubmitted) return;
    setExamSubmitted(true);
    setExamTimerArmed(false);
    examEndsAtRef.current = null;
    const results: Array<{
      exercise: PracticeExercise;
      correct: boolean;
      alreadyRecorded?: boolean;
    }> = [];
    examQuestions.forEach((q) => {
      const ans = examAnswers[q.id];
      if (q.kind === 'true_false') {
        results.push({ exercise: q, correct: ans === q.correctBool });
      } else if (q.kind === 'multiple_choice') {
        results.push({ exercise: q, correct: ans === q.correctOptionId });
      } else if (q.kind === 'guided_proof') {
        results.push({
          exercise: q,
          correct: Boolean(examSelfGrades[q.id]),
          alreadyRecorded: true
        });
      } else {
        // self_check is graded after submission; include in examHistory total/score
        // without double-recording mastery here
        results.push({
          exercise: q,
          correct: Boolean(examSelfGrades[q.id]),
          alreadyRecorded: true
        });
      }
    });
    if (results.length > 0) {
      onRecordExamBatch(results, examModeKind, examPreRecordedXpRef.current);
    }
  };
  submitExamRef.current = submitChallengeOrExam;

  const buildExamCorrectById = (grades: Record<string, boolean>): Record<string, boolean> => {
    const correctById: Record<string, boolean> = {};
    examQuestions.forEach((eq) => {
      const ea = examAnswers[eq.id];
      correctById[eq.id] =
        (eq.kind === 'true_false' && ea === eq.correctBool) ||
        (eq.kind === 'multiple_choice' && ea === eq.correctOptionId) ||
        ((eq.kind === 'self_check' || eq.kind === 'guided_proof') && Boolean(grades[eq.id]));
    });
    return correctById;
  };

  const examScore = useMemo(() => {
    let correct = 0;
    const correctById: Record<string, boolean> = {};
    examQuestions.forEach((q) => {
      const ans = examAnswers[q.id];
      const ok =
        (q.kind === 'true_false' && ans === q.correctBool) ||
        (q.kind === 'multiple_choice' && ans === q.correctOptionId) ||
        ((q.kind === 'self_check' || q.kind === 'guided_proof') && Boolean(examSelfGrades[q.id]));
      correctById[q.id] = ok;
      if (ok) correct += 1;
    });
    const weighted = computeWeightedExamScore(examQuestions, correctById);
    return { correct, total: examQuestions.length, weighted };
  }, [examQuestions, examAnswers, examSelfGrades]);

  const renderActiveExamOrChallenge = () => (
    <div className="space-y-4">
      <div className="sticky top-[var(--nav-height,56px)] z-20 rounded-xl bg-surface/95 md:backdrop-blur border border-line px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-ink inline-flex items-center gap-1.5">
            {examModeKind === 'mastery' ? (
              <Award className="w-3.5 h-3.5 text-brand" />
            ) : (
              <Timer className="w-3.5 h-3.5 text-axiom" />
            )}
            <span>
              {examModeKind === 'mastery' ? t.masteryChallengeTab : t.examPrepMode}:{' '}
              {examQuestions.length}
            </span>
          </span>
          {examModeKind === 'mock' && examTimerMin > 0 && !examSubmitted && (
            <span
              className={`font-mono font-semibold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                secondsLeft < 120
                  ? 'bg-danger/15 border-danger/45 text-danger'
                  : 'bg-subtle border-line-subtle text-ink'
              }`}
            >
              <Timer className="w-3 h-3" />
              <span>{formatTimer(secondsLeft)}</span>
            </span>
          )}
          {examSubmitted && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold px-2.5 py-0.5 rounded-full bg-success/15 border border-success/35 text-success">
                {t.examScoreTitle}: {examScore.correct}/{examScore.total} ·{' '}
                {examScore.weighted.pointsEarned}/{examScore.weighted.pointsMax} {t.examPointsShort}
              </span>
              <span className="font-mono font-bold px-2.5 py-0.5 rounded-full bg-brand/15 border border-brand/35 text-brand-text">
                {examScore.weighted.swissGrade.toFixed(2)} / 6.00
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!examSubmitted ? (
            <button
              type="button"
              onClick={submitChallengeOrExam}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t.submitExam}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setExamQuestions([])}
              className="px-3.5 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line text-ink text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.retakeExam}</span>
            </button>
          )}
        </div>
      </div>

      {/* Per-Chapter Weighted Post-Mortem Breakdown */}
      {examSubmitted && examScore.weighted.byStage.length > 0 && (
        <div className="rounded-xl bg-surface border border-line-subtle p-3.5 space-y-2 animate-pop">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-ink-muted inline-flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-brand" />
            <span>{t.examPostMortemTitle}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {examScore.weighted.byStage.map((row) => {
              const st = stageById[row.stageId];
              const pct = row.max > 0 ? Math.round((row.earned / row.max) * 100) : 0;
              return (
                <div
                  key={row.stageId}
                  className="rounded-lg bg-slate-950/75 border border-slate-800 px-3 py-2 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200 truncate">
                      {st ? getLocalizedText(st.shortTitle, locale) : row.stageId}
                    </span>
                    <span className="font-mono text-amber-300 shrink-0">
                      {row.earned}/{row.max} {t.examPointsShort}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={pct >= 70 ? 'h-full bg-emerald-500' : 'h-full bg-rose-500'}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {examQuestions.map((q, idx) => {
        const ans = examAnswers[q.id];
        const st = stageById[q.stageId];
        const stLabel = st ? getLocalizedText(st.shortTitle, locale) : q.stageId;
        const lvl = getMasteryLevel(masteryMap[q.id], solvedExerciseIds.has(q.id));
        const badge = getMasteryBadgeMeta(lvl, t);

        return (
          <div
            key={q.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-ink">
                  #{idx + 1}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                  <span className={`w-1.5 h-1.5 rounded-full ${getDifficultyDot(q.difficulty)}`} />
                  <span>{getDifficultyLabel(q.difficulty, t)}</span>
                </span>
                <span className="text-[11px] font-mono text-ink-muted">
                  · {getExerciseExamPoints(q.difficulty)} {t.examPointsShort} · {stLabel}
                </span>
              </div>
              {lvl !== 'not_started' && (
                <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${badge.cls}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                  <span>{badge.label}</span>
                </span>
              )}
            </div>

            <h4 className="text-sm sm:text-base font-bold text-slate-100">
              <MathText content={getLocalizedText(q.title, locale)} />
            </h4>
            <div className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5">
              <MathText content={getLocalizedText(q.prompt, locale)} />
            </div>

            {q.kind === 'true_false' && (
              <div className="flex gap-2.5">
                {[true, false].map((val) => {
                  const chosen = ans === val;
                  const correct = q.correctBool === val;
                  let cls = 'flex-1 py-2 px-3 rounded-xl border text-xs font-semibold transition ';
                  if (!examSubmitted) {
                    cls += chosen
                      ? 'bg-sky-600/30 border-sky-400 text-sky-100'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500';
                  } else if (correct) {
                    cls += 'bg-emerald-950/60 border-emerald-500 text-emerald-200';
                  } else if (chosen) {
                    cls += 'bg-rose-950/60 border-rose-500 text-rose-200';
                  } else {
                    cls += 'bg-slate-900/50 border-slate-800 text-slate-500';
                  }
                  return (
                    <button
                      key={String(val)}
                      disabled={examSubmitted}
                      onClick={() => setExamAnswers((prev) => ({ ...prev, [q.id]: val }))}
                      className={cls}
                    >
                      {val ? `✓ ${t.trueLabel}` : `✕ ${t.falseLabel}`}
                    </button>
                  );
                })}
              </div>
            )}

            {q.kind === 'multiple_choice' && q.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {deterministicShuffle(q.options, `exam:${examSessionNonce}:${q.id}`).map((opt) => {
                  const chosen = ans === opt.id;
                  const correct = q.correctOptionId === opt.id;
                  let cls = 'text-left p-3 rounded-xl border text-xs sm:text-sm transition ';
                  if (!examSubmitted) {
                    cls += chosen
                      ? 'bg-sky-600/30 border-sky-400 text-sky-100'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500';
                  } else if (correct) {
                    cls += 'bg-emerald-950/60 border-emerald-500 text-emerald-100';
                  } else if (chosen) {
                    cls += 'bg-rose-950/60 border-rose-500 text-rose-100';
                  } else {
                    cls += 'bg-slate-900/50 border-slate-800 text-slate-500';
                  }
                  return (
                    <button
                      key={opt.id}
                      disabled={examSubmitted}
                      onClick={() => setExamAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                      className={cls}
                    >
                      <MathText content={getLocalizedText(opt.text, locale)} />
                    </button>
                  );
                })}
              </div>
            )}

            {q.kind === 'guided_proof' && (
              <Suspense fallback={<ExerciseSubFallback />}>
                <GuidedProofBuilder
                  exercise={q}
                  cardMap={cardMap}
                  locale={locale}
                  t={t}
                  aiConfig={aiConfig}
                  aiContext={aiContext}
                  locked={examSubmitted}
                  onAskAiExercise={onAskAiExercise}
                  onComplete={({ correct, effectiveHintsUsed }) => {
                    if (examSubmitted) return;
                    setExamSelfGrades((prev) => ({ ...prev, [q.id]: correct }));
                    const xp = onRecordAttempt({
                      exercise: q,
                      correct,
                      hintsUsed: effectiveHintsUsed,
                      mode: examModeKind === 'mastery' ? 'mastery' : 'exam'
                    });
                    if (typeof xp === 'number' && xp > 0) {
                      examPreRecordedXpRef.current += xp;
                    }
                  }}
                />
              </Suspense>
            )}

            {q.kind === 'self_check' && (
              <Suspense fallback={<ExerciseSubFallback />}>
                <ProofWorkspace
                  exercise={q}
                  aiConfig={aiConfig}
                  aiContext={aiContext}
                  t={t}
                  onAskAiExercise={onAskAiExercise}
                  compact
                />
              </Suspense>
            )}

            {examSubmitted && (
              <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/30 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-300">
                    {t.solutionTitle}
                  </div>
                  {q.verification && (
                    <button
                      type="button"
                      onClick={() => setActiveLeanReceipt(q.verification!)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[10px] font-medium transition"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{t.leanVerifiedBadge}</span>
                    </button>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  <MathText content={getLocalizedText(q.solution, locale)} />
                </div>
                {q.kind === 'self_check' && (
                  <div className="pt-2 border-t border-emerald-500/20 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-slate-400">{t.examSelfGradePrompt}</span>
                    <button
                      disabled={examSelfGrades[q.id] !== undefined}
                      onClick={() => {
                        if (examSelfGrades[q.id] !== undefined) return;
                        const nextGrades = { ...examSelfGrades, [q.id]: true };
                        setExamSelfGrades(nextGrades);
                        const xpEarned = onRecordAttempt({
                          exercise: q,
                          correct: true,
                          hintsUsed: 0,
                          mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
                          confidence: 'easy'
                        });
                        onUpdateLatestExamHistory(
                          examQuestions,
                          buildExamCorrectById(nextGrades),
                          typeof xpEarned === 'number' ? xpEarned : 0
                        );
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        examSelfGrades[q.id] === true
                          ? 'bg-emerald-600 text-white border-emerald-400'
                          : examSelfGrades[q.id] !== undefined
                          ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-emerald-400/60'
                      }`}
                    >
                      ✓ {t.confidenceEasy}
                    </button>
                    <button
                      disabled={examSelfGrades[q.id] !== undefined}
                      onClick={() => {
                        if (examSelfGrades[q.id] !== undefined) return;
                        const nextGrades = { ...examSelfGrades, [q.id]: true };
                        setExamSelfGrades(nextGrades);
                        const xpEarned = onRecordAttempt({
                          exercise: q,
                          correct: true,
                          hintsUsed: 1,
                          mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
                          confidence: 'good'
                        });
                        onUpdateLatestExamHistory(
                          examQuestions,
                          buildExamCorrectById(nextGrades),
                          typeof xpEarned === 'number' ? xpEarned : 0
                        );
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        examSelfGrades[q.id] !== undefined
                          ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-amber-400/60'
                      }`}
                    >
                      ~ {t.confidenceGood}
                    </button>
                    <button
                      disabled={examSelfGrades[q.id] !== undefined}
                      onClick={() => {
                        if (examSelfGrades[q.id] !== undefined) return;
                        const nextGrades = { ...examSelfGrades, [q.id]: false };
                        setExamSelfGrades(nextGrades);
                        const xpEarned = onRecordAttempt({
                          exercise: q,
                          correct: false,
                          hintsUsed: 0,
                          mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
                          confidence: 'again'
                        });
                        onUpdateLatestExamHistory(
                          examQuestions,
                          buildExamCorrectById(nextGrades),
                          typeof xpEarned === 'number' ? xpEarned : 0
                        );
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        examSelfGrades[q.id] === false
                          ? 'bg-rose-600/80 text-white border-rose-400'
                          : examSelfGrades[q.id] !== undefined
                          ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-rose-400/60'
                      }`}
                    >
                      ✕ {t.confidenceAgain}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-4 sm:py-5 space-y-4">
      {/* Header & Calm Segmented Submode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
            {t.exercisesTab}
          </h2>
          <span className="text-xs font-mono text-ink-muted">
            {solvedExerciseIds.size}/{course.exercises.length} {t.solvedBadge}
          </span>
        </div>

        <div className="inline-flex items-center rounded-xl bg-subtle p-1 border border-line-subtle overflow-x-auto no-scrollbar gap-0.5 self-start md:self-auto max-w-full">
          {(
            [
              { id: 'practice', label: t.chapterPracticeMode, icon: BookOpen, badge: null },
              { id: 'flashcards', label: t.flashcardsTab, icon: Layers, badge: null },
              { id: 'counterexamples', label: t.ceLabTab, icon: ShieldAlert, badge: null },
              {
                id: 'mastery',
                label: t.masteryChallengeTab,
                icon: Award,
                badge:
                  dueExercises.length > 0 ? (
                    <span className="text-[10px] px-1.5 py-0.5 leading-none rounded-full bg-danger/15 text-danger font-mono font-semibold">
                      {dueExercises.length}
                    </span>
                  ) : null
              },
              { id: 'exam', label: t.examPrepMode, icon: Timer, badge: null }
            ] as const
          ).map((mode) => {
            const active = subMode === mode.id;
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setSubMode(mode.id);
                  setExamQuestions([]);
                  setShowFilterPopover(false);
                }}
                className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-elevated text-ink font-semibold border border-line shadow-sm'
                    : 'text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mode.label}</span>
                {mode.badge}
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE 1B: GRIMOIRE FLASHCARDS */}
      {subMode === 'flashcards' && (
        <Suspense fallback={<ExerciseSubFallback />}>
          <FlashcardSprint
            course={course}
            unlockedSet={unlockedSet}
            cardRecall={cardRecall}
            locale={locale}
            t={t}
            onRecordCardRecall={onRecordCardRecall}
            onAskAiCard={onAskAiCard}
          />
        </Suspense>
      )}

      {/* MODE 1C: DROP-A-HYPOTHESIS COUNTEREXAMPLE LAB */}
      {subMode === 'counterexamples' && (
        <Suspense fallback={<ExerciseSubFallback />}>
          <CounterexampleLab
            course={course}
            cardMap={cardMap}
            solvedCounterexampleKeys={solvedCounterexampleKeys}
            locale={locale}
            t={t}
            onInspectCard={onInspectCard}
            onSolveCounterexample={onSolveCounterexample}
          />
        </Suspense>
      )}

      {/* MODE 1: CHAPTER PRACTICE */}
      {subMode === 'practice' && (
        <div className="space-y-3.5">
          {/* Chapter Rail */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => setSelectedStageId('ALL')}
              className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                selectedStageId === 'ALL'
                  ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                  : 'bg-surface text-ink-muted border-line-subtle hover:text-ink'
              }`}
            >
              {t.allUnlockedChapters} ({unlockedExercises.length})
            </button>
            {course.chapterStages.map((st) => {
              const count = exerciseCountByStage[st.id] || 0;
              const unlocked = unlockedStageIds.has(st.id);
              const active = selectedStageId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStageId(st.id)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                      : unlocked
                      ? 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
                      : 'bg-subtle/60 text-ink-muted/70 border-line-subtle'
                  }`}
                >
                  {!unlocked && <Lock className="w-3 h-3 opacity-70" />}
                  <span>{getLocalizedText(st.shortTitle, locale)}</span>
                  <span className="text-[11px] font-mono text-ink-muted">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Search + List/Focus Switch + Filter Popover Row */}
          <div className="flex flex-wrap items-center gap-2 relative">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={practiceSearch}
                onChange={(e) => setPracticeSearch(e.target.value)}
                placeholder={t.exerciseSearchPlaceholder || t.searchPlaceholder}
                aria-label={t.exerciseSearchPlaceholder || t.searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-surface border border-line-subtle text-base sm:text-xs text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
              />
              {practiceSearch && (
                <button
                  type="button"
                  onClick={() => setPracticeSearch('')}
                  aria-label={t.close}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* List vs 1-at-a-time Focus Switch */}
              <div className="inline-flex rounded-lg bg-subtle p-0.5 border border-line-subtle">
                <button
                  type="button"
                  aria-pressed={practiceLayout === 'list'}
                  onClick={() => setPracticeLayout('list')}
                  title={t.practiceViewList || 'List'}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition ${
                    practiceLayout === 'list'
                      ? 'bg-elevated text-ink font-semibold shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.practiceViewList || 'List'}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={practiceLayout === 'focus'}
                  onClick={() => setPracticeLayout('focus')}
                  title={t.practiceViewFocus || 'Focus'}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition ${
                    practiceLayout === 'focus'
                      ? 'bg-elevated text-ink font-semibold shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.practiceViewFocus || 'Focus'}</span>
                </button>
              </div>

              {dueExercises.length > 0 && (
                <button
                  type="button"
                  aria-pressed={onlyDue}
                  onClick={() => setOnlyDue((d) => !d)}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                    onlyDue
                      ? 'bg-danger/15 text-danger border-danger/40'
                      : 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>
                    {t.dueShort} ({dueExercises.length})
                  </span>
                </button>
              )}

              <button
                type="button"
                aria-expanded={showFilterPopover}
                aria-haspopup="dialog"
                onClick={() => setShowFilterPopover((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                  showFilterPopover || activeFilterCount > 0
                    ? 'bg-elevated text-ink border-line shadow-sm'
                    : 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t.filtersBtn || 'Filters'}</span>
                {activeFilterCount > 0 && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-brand/20 text-brand-text">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {showFilterPopover && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowFilterPopover(false)}
                  aria-hidden="true"
                />
                <div
                  role="dialog"
                  aria-label={t.filtersBtn || 'Filters'}
                  className="absolute right-0 top-11 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-surface border border-line shadow-xl p-4 space-y-3.5 animate-pop"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-line-subtle">
                    <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" />
                      <span>{t.filtersBtn || 'Filters'}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={clearPracticeFilters}
                          className="text-[11px] font-medium text-ink-muted hover:text-ink underline"
                        >
                          {t.clearFiltersBtn || 'Clear filters'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowFilterPopover(false)}
                        aria-label={t.close}
                        className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-subtle transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Difficulty */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-ink-muted">
                      {t.filterDifficultyLabel || 'Difficulty'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['ALL', 'warmup', 'standard', 'exam'] as const).map((diff) => {
                        const active = difficultyFilter === diff;
                        return (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => setDifficultyFilter(diff)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                              active
                                ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                                : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                            }`}
                          >
                            {diff !== 'ALL' && (
                              <span className={`w-1.5 h-1.5 rounded-full ${getDifficultyDot(diff)}`} />
                            )}
                            <span>{diff === 'ALL' ? t.diffAll : getDifficultyLabel(diff, t)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Exercise Type */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-ink-muted">
                      {t.filterTypeLabel || 'Exercise Type'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'ALL', label: t.kindFilterAll },
                          { id: 'guided_proof', label: t.kindGuidedProof },
                          { id: 'true_false', label: t.kindTrueFalse },
                          { id: 'multiple_choice', label: t.kindMultipleChoice },
                          { id: 'self_check', label: t.kindSelfCheck }
                        ] as const
                      ).map((k) => {
                        const active = kindFilter === k.id;
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => setKindFilter(k.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                              active
                                ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                                : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                            }`}
                          >
                            {k.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Status Checkboxes */}
                  <div className="space-y-1.5 pt-1 border-t border-line-subtle">
                    <div className="text-[11px] font-medium text-ink-muted">
                      {t.filterStatusLabel || 'Status'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        aria-pressed={onlyDue}
                        onClick={() => setOnlyDue((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          onlyDue
                            ? 'bg-danger/15 text-danger border-danger/40'
                            : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
                        }`}
                      >
                        {t.onlyDueFilter} ({dueExercises.length})
                      </button>
                      <button
                        type="button"
                        aria-pressed={onlyMistakes}
                        onClick={() => setOnlyMistakes((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          onlyMistakes
                            ? 'bg-brand/15 text-brand-text border-brand/40'
                            : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
                        }`}
                      >
                        {t.onlyMistakesFilter} ({mistakeExercises.length})
                      </button>
                      <button
                        type="button"
                        aria-pressed={onlyUnsolved}
                        onClick={() => setOnlyUnsolved((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          onlyUnsolved
                            ? 'bg-elevated text-ink font-semibold border-line'
                            : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
                        }`}
                      >
                        {t.onlyUnsolved}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Active Filter Chips (only shown when ≥ 1 filter is active) */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {difficultyFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setDifficultyFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
                >
                  <span>{getDifficultyLabel(difficultyFilter, t)}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {kindFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setKindFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
                >
                  <span>{getKindLabel(kindFilter, t)}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {onlyDue && (
                <button
                  type="button"
                  onClick={() => setOnlyDue(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger/12 border border-danger/30 text-danger transition"
                >
                  <span>{t.onlyDueFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {onlyMistakes && (
                <button
                  type="button"
                  onClick={() => setOnlyMistakes(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand/12 border border-brand/30 text-brand-text transition"
                >
                  <span>{t.onlyMistakesFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {onlyUnsolved && (
                <button
                  type="button"
                  onClick={() => setOnlyUnsolved(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
                >
                  <span>{t.onlyUnsolved}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              <span className="text-[11px] font-mono text-ink-muted ml-1">
                ({filteredExercises.length})
              </span>
              <button
                type="button"
                onClick={clearPracticeFilters}
                className="text-[11px] text-ink-muted hover:text-ink underline ml-auto"
              >
                {t.clearFiltersBtn || 'Clear filters'}
              </button>
            </div>
          )}

          {selectedStageLocked ? (
            <div className="rounded-2xl border border-line-subtle bg-surface p-8 text-center space-y-2.5">
              <Lock className="w-6 h-6 text-ink-muted mx-auto" />
              <p className="text-xs sm:text-sm text-ink-secondary max-w-md mx-auto">
                {t.chapterExerciseLocked}
              </p>
            </div>
          ) : filteredExercises.length === 0 ? (
            <div className="rounded-2xl border border-line-subtle bg-surface p-8 text-center space-y-2">
              <p className="text-xs sm:text-sm text-ink-muted">
                {unlockedExercises.length === 0 && course.exercises.length > 0
                  ? t.chapterExerciseLocked
                  : t.noExercisesYet}
              </p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearPracticeFilters}
                  className="text-xs font-medium text-brand-text hover:underline"
                >
                  {t.clearFiltersBtn || 'Clear filters'}
                </button>
              )}
            </div>
          ) : practiceLayout === 'focus' ? (
            (() => {
              const ex = filteredExercises[clampedFocusIndex];
              if (!ex) return null;
              const st = stageById[ex.stageId];
              const label = st ? getLocalizedText(st.shortTitle, locale) : ex.stageId;
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface border border-line-subtle text-xs">
                    <button
                      type="button"
                      disabled={clampedFocusIndex <= 0}
                      onClick={() => setFocusIndex((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-subtle hover:bg-elevated disabled:opacity-40 border border-line-subtle text-ink-secondary hover:text-ink font-medium transition"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>{t.tourPrevBtn}</span>
                    </button>
                    <span className="font-mono text-ink-secondary tabular-nums">
                      {clampedFocusIndex + 1} / {filteredExercises.length}
                    </span>
                    <button
                      type="button"
                      disabled={clampedFocusIndex >= filteredExercises.length - 1}
                      onClick={() =>
                        setFocusIndex((i) => Math.min(filteredExercises.length - 1, i + 1))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-subtle hover:bg-elevated disabled:opacity-40 border border-line-subtle text-ink-secondary hover:text-ink font-medium transition"
                    >
                      <span>{t.tourNextBtn}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <PracticeCard
                    key={ex.id}
                    exercise={ex}
                    stageLabel={label}
                    cardMap={cardMap}
                    isSolved={solvedExerciseIds.has(ex.id)}
                    masteryRecord={masteryMap[ex.id]}
                    resetEpoch={resetEpoch}
                    locale={locale}
                    t={t}
                    aiConfig={aiConfig}
                    aiContext={aiContext}
                    onRecordAttempt={handlePracticeRecordAttempt}
                    onInspectCard={onInspectCard}
                    onInspectLean={setActiveLeanReceipt}
                    onAskAiExercise={onAskAiExercise}
                  />
                </div>
              );
            })()
          ) : (
            <div className="space-y-4">
              {filteredExercises.slice(0, visibleListCount).map((ex) => {
                const st = stageById[ex.stageId];
                const label = st ? getLocalizedText(st.shortTitle, locale) : ex.stageId;
                return (
                  <PracticeCard
                    key={ex.id}
                    exercise={ex}
                    stageLabel={label}
                    cardMap={cardMap}
                    isSolved={solvedExerciseIds.has(ex.id)}
                    masteryRecord={masteryMap[ex.id]}
                    resetEpoch={resetEpoch}
                    locale={locale}
                    t={t}
                    aiConfig={aiConfig}
                    aiContext={aiContext}
                    onRecordAttempt={handlePracticeRecordAttempt}
                    onInspectCard={onInspectCard}
                    onInspectLean={setActiveLeanReceipt}
                    onAskAiExercise={onAskAiExercise}
                  />
                );
              })}
              {filteredExercises.length > visibleListCount && (
                <div className="flex justify-center pt-1 pb-2">
                  <button
                    type="button"
                    onClick={() => setVisibleListCount((c) => c + PRACTICE_PAGE_SIZE)}
                    className="px-4 py-2 rounded-xl bg-surface hover:bg-elevated border border-line text-xs font-medium text-ink-secondary hover:text-ink transition"
                  >
                    + {Math.min(PRACTICE_PAGE_SIZE, filteredExercises.length - visibleListCount)} / {filteredExercises.length - visibleListCount}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: MASTERY CHALLENGE */}
      {subMode === 'mastery' && (
        <div className="space-y-4">
          {examQuestions.length === 0 ? (
            <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-semibold text-ink inline-flex items-center gap-2">
                  <Award className="w-5 h-5 text-brand" />
                  <span>{t.masteryChallengeTitle}</span>
                </h3>
                <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                  {t.masteryChallengeDesc}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-ink-secondary">
                <span className="px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3 h-3 text-danger" />
                  <span>{t.onlyDueFilter}:</span>
                  <b className="font-mono text-ink">{dueExercises.length}</b>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle inline-flex items-center gap-1.5">
                  <BookOpen className="w-3 h-3 text-success" />
                  <span>{t.examUnlockedOnly}:</span>
                  <b className="font-mono text-ink">{unlockedExercises.length}</b>
                </span>
              </div>
              {unlockedExercises.length === 0 ? (
                <div className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-xs sm:text-sm text-brand-text">
                  {t.examNotEnough}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={startMasteryChallenge}
                  className="px-5 py-2.5 rounded-xl bg-brand text-ink-inverse font-semibold text-sm hover:opacity-95 transition inline-flex items-center gap-2"
                >
                  <Award className="w-4 h-4" />
                  <span>{t.startMasteryChallengeBtn}</span>
                </button>
              )}
            </div>
          ) : (
            renderActiveExamOrChallenge()
          )}
        </div>
      )}

      {/* MODE 3: MOCK EXAM PREP */}
      {subMode === 'exam' && (
        <div className="space-y-4">
          {examQuestions.length === 0 ? (
            <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-ink inline-flex items-center gap-2">
                  <Timer className="w-5 h-5 text-axiom" />
                  <span>{t.examSetupTitle}</span>
                </h3>
                <p className="text-xs text-ink-muted mt-1">
                  {t.examUnlockedOnly}: {unlockedExercises.length} {t.exercisesTab}
                </p>
              </div>

              {unlockedExercises.length === 0 ? (
                <div className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-xs sm:text-sm text-brand-text">
                  {t.examNotEnough}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-ink-secondary">{t.examLengthLabel}</div>
                      <div className="flex gap-1.5">
                        {[4, 6, 10].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setExamLength(n)}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition ${
                              examLength === n
                                ? 'bg-elevated text-ink border-line shadow-sm'
                                : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-ink-secondary">{t.examMixLabel}</div>
                      <div className="flex flex-col gap-1.5">
                        {(
                          [
                            ['balanced', t.examMixBalanced],
                            ['exam_only', t.examMixExamOnly]
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setExamMix(val)}
                            className={`py-1.5 px-3 rounded-lg text-xs font-medium border text-left transition ${
                              examMix === val
                                ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                                : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-ink-secondary">{t.examTimerLabel}</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[0, 15, 30, 45].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setExamTimerMin(mins)}
                            className={`py-1.5 rounded-lg text-xs font-medium border transition ${
                              examTimerMin === mins
                                ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                                : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                            }`}
                          >
                            {mins === 0 ? t.examTimerOff : `${mins} min`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={startMockExam}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand text-ink-inverse font-semibold text-sm hover:opacity-95 transition inline-flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    <span>{t.startExam}</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            renderActiveExamOrChallenge()
          )}
        </div>
      )}

      {/* Lean 4 Proof Receipt Modal */}
      {activeLeanReceipt && (
        <Suspense fallback={null}>
          <LeanReceiptModal
            receipt={activeLeanReceipt}
            t={t}
            onClose={() => setActiveLeanReceipt(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
