import { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  computeWeightedExamScore,
  getDueExercises,
  getExerciseExamPoints,
  getMasteryLevel,
  getUnlockedStageIds,
  isExerciseDue,
  isExerciseMistake
} from '../utils/mastery';
import { LeanReceiptModal } from './exercises/LeanReceiptModal';
import { ProofWorkspace } from './exercises/ProofWorkspace';
import { GuidedProofBuilder } from './exercises/GuidedProofBuilder';
import { FlashcardSprint } from './exercises/FlashcardSprint';
import { CounterexampleLab } from './exercises/CounterexampleLab';
import { useWakeLock } from '../utils/pwa';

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
  onRecordAttempt: (payload: ExerciseAttemptPayload) => void;
  onRecordExamBatch: (
    attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
    mode: 'mock' | 'mastery'
  ) => void;
  onUpdateLatestExamHistory: (
    questions: PracticeExercise[],
    correctById: Record<string, boolean>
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

function getDifficultyStyle(diff: ExerciseDifficulty) {
  switch (diff) {
    case 'warmup':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'standard':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'exam':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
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
  if (kind === 'guided_proof') return `🪜 ${t.kindGuidedProof}`;
  return t.kindSelfCheck;
}

function getMasteryBadgeMeta(level: MasteryLevel, t: Record<string, string>) {
  switch (level) {
    case 'mastered':
      return {
        label: `👑 ${t.masteryMastered}`,
        cls: 'bg-amber-500/20 text-amber-200 border-amber-400/55'
      };
    case 'proficient':
      return {
        label: `★ ${t.masteryProficient}`,
        cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
      };
    case 'familiar':
      return {
        label: `● ${t.masteryFamiliar}`,
        cls: 'bg-sky-500/20 text-sky-200 border-sky-400/45'
      };
    case 'attempted':
      return {
        label: `↻ ${t.masteryAttempted}`,
        cls: 'bg-rose-500/20 text-rose-200 border-rose-400/45'
      };
    default:
      return {
        label: t.masteryNotStarted,
        cls: 'bg-slate-800 text-slate-400 border-slate-700'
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
  locale: Locale;
  t: Record<string, string>;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => void;
  onInspectCard: (cardId: string) => void;
  onInspectLean: (receipt: LeanVerification) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
}

function PracticeCard({
  exercise,
  stageLabel,
  cardMap,
  isSolved,
  masteryRecord,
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

  // Reset local card UI when course progress is reset while staying on Exercises
  useEffect(() => {
    if (!masteryRecord && !isSolved) {
      setSelectedBool(null);
      setSelectedOption(null);
      setSelfRated(null);
      setRevealedHints(0);
      setShowSolution(false);
      setAiSuggestedRating(null);
    }
  }, [masteryRecord, isSolved]);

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
      className={`rounded-2xl border p-4 sm:p-5 transition-all duration-200 ${
        isAnswered
          ? isCorrect
            ? 'animate-pop bg-slate-900/95 border-emerald-400/65 shadow-lg shadow-emerald-500/10'
            : 'animate-shake bg-slate-900/95 border-rose-500/60 shadow-lg shadow-rose-500/10'
          : masteryLevel === 'mastered'
          ? 'bg-slate-900/90 border-amber-400/45'
          : isSolved
          ? 'bg-slate-900/90 border-emerald-500/40'
          : 'bg-slate-900/85 border-slate-800 hover:border-slate-700'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getDifficultyStyle(
              exercise.difficulty
            )}`}
          >
            {getDifficultyLabel(exercise.difficulty, t)}
          </span>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            {getKindLabel(exercise.kind, t)}
          </span>
          <span className="text-[11px] text-slate-400 font-mono">{stageLabel}</span>
          {exercise.verification && (
            <button
              onClick={() => onInspectLean(exercise.verification!)}
              className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-400/40 transition"
              title={exercise.verification.theoremName}
            >
              ✓ {t.leanVerifiedBadge}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {due && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/50">
              ↻ {t.dueShort}
            </span>
          )}
          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${masteryBadge.cls}`}
          >
            {masteryBadge.label}
          </span>
        </div>
      </div>

      {/* Title & Prompt */}
      <h3 className="text-base sm:text-lg font-bold text-white mb-2.5 leading-snug">
        <MathText content={getLocalizedText(exercise.title, locale)} />
      </h3>
      <div className="text-sm sm:text-base text-slate-100 leading-relaxed bg-slate-950/80 border border-slate-700/85 rounded-xl p-4 mb-4">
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
                disabled={isAnswered}
                onClick={() => handleBoolChoice(val)}
                className={cls}
              >
                {val ? `✓ ${t.trueLabel}` : `✕ ${t.falseLabel}`}
              </button>
            );
          })}
        </div>
      )}

      {exercise.kind === 'multiple_choice' && exercise.options && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3.5">
          {exercise.options.map((opt) => {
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
          className={`text-sm font-semibold px-3.5 py-2.5 rounded-lg mb-3 border ${
            isCorrect
              ? 'bg-emerald-950/55 border-emerald-400/50 text-emerald-200'
              : 'bg-rose-950/55 border-rose-400/50 text-rose-200'
          }`}
        >
          {isCorrect ? `✓ ${t.correctFeedback}` : `✕ ${t.incorrectFeedback}`}
        </div>
      )}

      {/* Progressive Hints */}
      {revealedHints > 0 && (
        <div className="space-y-2 mb-3.5">
          {exercise.hints.slice(0, revealedHints).map((h, idx) => (
            <div
              key={idx}
              className="text-sm text-amber-50 bg-amber-950/40 border border-amber-400/40 rounded-lg px-3.5 py-2.5 leading-relaxed"
            >
              <span className="font-bold text-amber-300 mr-1.5">💡 #{idx + 1}:</span>
              <MathText content={getLocalizedText(h, locale)} />
            </div>
          ))}
        </div>
      )}

      {/* Guided Multi-Step Proof Builder */}
      {exercise.kind === 'guided_proof' && (
        <GuidedProofBuilder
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
      )}

      {/* Visible Proof Workspace (Stylus Canvas + Photo + LaTeX Scratchpad) */}
      {exercise.kind === 'self_check' && (
        <ProofWorkspace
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
      )}

      {/* Action Bar: Hint + Solution Toggle + Ask AI */}
      <div className="flex flex-wrap items-center gap-2">
        {revealedHints < exercise.hints.length && (
          <button
            onClick={() => setRevealedHints((n) => Math.min(n + 1, exercise.hints.length))}
            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-semibold transition"
          >
            💡 {revealedHints === 0 ? t.showHint : t.nextHint} ({revealedHints}/
            {exercise.hints.length})
          </button>
        )}
        <button
          onClick={() => setShowSolution((s) => !s)}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition"
        >
          {showSolution ? t.hideSolution : t.showSolution}
        </button>
        <button
          onClick={() => onAskAiExercise(exercise)}
          className="ml-auto px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold transition"
        >
          ✨ {t.askAiBtn}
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
}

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
  const [activeLeanReceipt, setActiveLeanReceipt] = useState<LeanVerification | null>(null);

  // Shared Exam / Mastery Challenge state
  const [examLength, setExamLength] = useState<number>(4);
  const [examMix, setExamMix] = useState<'balanced' | 'exam_only'>('balanced');
  const [examTimerMin, setExamTimerMin] = useState<number>(15);
  const [examModeKind, setExamModeKind] = useState<'mock' | 'mastery'>('mock');
  const [examQuestions, setExamQuestions] = useState<PracticeExercise[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<string, boolean | string>>({});
  const [examSelfGrades, setExamSelfGrades] = useState<Record<string, boolean>>({});
  const [examSubmitted, setExamSubmitted] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [examTimerArmed, setExamTimerArmed] = useState<boolean>(false);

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
    setActiveLeanReceipt(null);
    setExamQuestions([]);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    setSecondsLeft(0);
    setExamTimerArmed(false);
  }, [course.courseId]);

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
    return course.exercises.filter((ex) => {
      if (selectedStageId !== 'ALL' && ex.stageId !== selectedStageId) return false;
      if (selectedStageId === 'ALL' && !unlockedStageIds.has(ex.stageId)) return false;
      if (difficultyFilter !== 'ALL' && ex.difficulty !== difficultyFilter) return false;
      if (kindFilter !== 'ALL' && ex.kind !== kindFilter) return false;
      if (onlyUnsolved && solvedExerciseIds.has(ex.id)) return false;
      if (onlyDue && !isExerciseDue(masteryMap[ex.id])) return false;
      if (onlyMistakes && !isExerciseMistake(masteryMap[ex.id])) return false;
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
    solvedExerciseIds,
    masteryMap
  ]);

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
      const byDiff: Record<ExerciseDifficulty, PracticeExercise[]> = {
        warmup: shuffleArray(source.filter((e) => e.difficulty === 'warmup')),
        standard: shuffleArray(source.filter((e) => e.difficulty === 'standard')),
        exam: shuffleArray(source.filter((e) => e.difficulty === 'exam'))
      };
      const out: PracticeExercise[] = [];
      const order: ExerciseDifficulty[] = ['warmup', 'standard', 'exam'];
      let cursor = 0;
      while (out.length < Math.min(examLength, source.length)) {
        const bucket = byDiff[order[cursor % order.length]];
        if (bucket.length > 0) {
          out.push(bucket.pop()!);
        }
        cursor += 1;
        if (cursor > source.length * 4) break;
      }
      picked = out;
    } else {
      picked = shuffleArray(source).slice(0, examLength);
    }

    setExamModeKind('mock');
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
      onRecordExamBatch(results, examModeKind);
    }
  };
  submitExamRef.current = submitChallengeOrExam;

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
      <div className="sticky top-[var(--nav-height,56px)] z-20 rounded-xl bg-slate-950/95 md:backdrop-blur border border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-bold text-amber-300">
            {examModeKind === 'mastery' ? `👑 ${t.masteryChallengeTab}` : `⏱ ${t.examPrepMode}`}:{' '}
            {examQuestions.length}
          </span>
          {examModeKind === 'mock' && examTimerMin > 0 && !examSubmitted && (
            <span
              className={`font-mono font-bold px-2 py-0.5 rounded-md border ${
                secondsLeft < 120
                  ? 'bg-rose-950/60 border-rose-500/50 text-rose-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200'
              }`}
            >
              ⏱ {formatTimer(secondsLeft)}
            </span>
          )}
          {examSubmitted && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                {t.examScoreTitle}: {examScore.correct}/{examScore.total} ·{' '}
                {examScore.weighted.pointsEarned}/{examScore.weighted.pointsMax} {t.examPointsShort}
              </span>
              <span className="font-mono font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200">
                {examScore.weighted.swissGrade.toFixed(2)} / 6.00
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!examSubmitted ? (
            <button
              onClick={submitChallengeOrExam}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
            >
              ✓ {t.submitExam}
            </button>
          ) : (
            <button
              onClick={() => setExamQuestions([])}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold transition"
            >
              ↻ {t.retakeExam}
            </button>
          )}
        </div>
      </div>

      {/* Per-Chapter Weighted Post-Mortem Breakdown */}
      {examSubmitted && examScore.weighted.byStage.length > 0 && (
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2 animate-pop">
          <div className="text-[11px] uppercase tracking-wider font-bold text-amber-300">
            📊 {t.examPostMortemTitle}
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
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-slate-800 text-amber-300">
                  #{idx + 1}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getDifficultyStyle(
                    q.difficulty
                  )}`}
                >
                  {getDifficultyLabel(q.difficulty, t)}
                </span>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-800/80 text-amber-300 border border-slate-700">
                  {getExerciseExamPoints(q.difficulty)} {t.examPointsShort}
                </span>
                <span className="text-[11px] text-slate-400">{stLabel}</span>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                {badge.label}
              </span>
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
                {q.options.map((opt) => {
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
                  onRecordAttempt({
                    exercise: q,
                    correct,
                    hintsUsed: effectiveHintsUsed,
                    mode: examModeKind === 'mastery' ? 'mastery' : 'exam'
                  });
                }}
              />
            )}

            {q.kind === 'self_check' && (
              <ProofWorkspace
                exercise={q}
                aiConfig={aiConfig}
                aiContext={aiContext}
                t={t}
                onAskAiExercise={onAskAiExercise}
                compact
              />
            )}

            {examSubmitted && (
              <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/30 space-y-2">
                <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-300">
                  {t.solutionTitle}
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
                        onRecordAttempt({
                          exercise: q,
                          correct: true,
                          hintsUsed: 0,
                          mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
                          confidence: 'easy'
                        });
                        const correctById: Record<string, boolean> = {};
                        examQuestions.forEach((eq) => {
                          const ea = examAnswers[eq.id];
                          correctById[eq.id] =
                            (eq.kind === 'true_false' && ea === eq.correctBool) ||
                            (eq.kind === 'multiple_choice' && ea === eq.correctOptionId) ||
                            ((eq.kind === 'self_check' || eq.kind === 'guided_proof') &&
                              Boolean(nextGrades[eq.id]));
                        });
                        onUpdateLatestExamHistory(examQuestions, correctById);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        examSelfGrades[q.id] === true
                          ? 'bg-emerald-600 text-white border-emerald-400'
                          : examSelfGrades[q.id] !== undefined
                          ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-emerald-400/60'
                      }`}
                    >
                      ✓ {t.trueLabel}
                    </button>
                    <button
                      disabled={examSelfGrades[q.id] !== undefined}
                      onClick={() => {
                        if (examSelfGrades[q.id] !== undefined) return;
                        const nextGrades = { ...examSelfGrades, [q.id]: false };
                        setExamSelfGrades(nextGrades);
                        onRecordAttempt({
                          exercise: q,
                          correct: false,
                          hintsUsed: 0,
                          mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
                          confidence: 'again'
                        });
                        const correctById: Record<string, boolean> = {};
                        examQuestions.forEach((eq) => {
                          const ea = examAnswers[eq.id];
                          correctById[eq.id] =
                            (eq.kind === 'true_false' && ea === eq.correctBool) ||
                            (eq.kind === 'multiple_choice' && ea === eq.correctOptionId) ||
                            ((eq.kind === 'self_check' || eq.kind === 'guided_proof') &&
                              Boolean(nextGrades[eq.id]));
                        });
                        onUpdateLatestExamHistory(examQuestions, correctById);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        examSelfGrades[q.id] === false
                          ? 'bg-rose-600/80 text-white border-rose-400'
                          : examSelfGrades[q.id] !== undefined
                          ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-rose-400/60'
                      }`}
                    >
                      ✕ {t.falseLabel}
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
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-5 space-y-5">
      {/* Header & Submode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-100">
            {t.exercisesTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{t.exercisesSubtitle}</p>
        </div>
        <div className="inline-flex flex-wrap rounded-xl bg-slate-900 p-1 border border-slate-800 self-start gap-0.5">
          <button
            onClick={() => {
              setSubMode('practice');
              setExamQuestions([]);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subMode === 'practice'
                ? 'bg-sky-600/25 text-sky-200 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📚 {t.chapterPracticeMode} ({solvedExerciseIds.size}/{course.exercises.length})
          </button>
          <button
            onClick={() => {
              setSubMode('flashcards');
              setExamQuestions([]);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subMode === 'flashcards'
                ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🃏 {t.flashcardsTab}
          </button>
          <button
            onClick={() => {
              setSubMode('counterexamples');
              setExamQuestions([]);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subMode === 'counterexamples'
                ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            ⚡ {t.ceLabTab}
          </button>
          <button
            onClick={() => {
              setSubMode('mastery');
              setExamQuestions([]);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1 ${
              subMode === 'mastery'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>👑 {t.masteryChallengeTab}</span>
            {dueExercises.length > 0 && (
              <span className="text-[10px] px-1.5 rounded-full bg-rose-500/30 text-rose-200">
                {dueExercises.length}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              setSubMode('exam');
              setExamQuestions([]);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subMode === 'exam'
                ? 'bg-emerald-600/25 text-emerald-200 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            ⏱ {t.examPrepMode}
          </button>
        </div>
      </div>

      {/* MODE 1B: GRIMOIRE FLASHCARDS */}
      {subMode === 'flashcards' && (
        <FlashcardSprint
          course={course}
          unlockedSet={unlockedSet}
          cardRecall={cardRecall}
          locale={locale}
          t={t}
          onRecordCardRecall={onRecordCardRecall}
          onAskAiCard={onAskAiCard}
        />
      )}

      {/* MODE 1C: DROP-A-HYPOTHESIS COUNTEREXAMPLE LAB */}
      {subMode === 'counterexamples' && (
        <CounterexampleLab
          course={course}
          cardMap={cardMap}
          solvedCounterexampleKeys={solvedCounterexampleKeys}
          locale={locale}
          t={t}
          onInspectCard={onInspectCard}
          onSolveCounterexample={onSolveCounterexample}
        />
      )}

      {/* MODE 1: CHAPTER PRACTICE */}
      {subMode === 'practice' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSelectedStageId('ALL')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                selectedStageId === 'ALL'
                  ? 'bg-sky-600/25 text-sky-200 border-sky-500/45'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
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
                  onClick={() => setSelectedStageId(st.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-sky-600/25 text-sky-200 border-sky-500/45'
                      : unlocked
                      ? 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      : 'bg-slate-950/60 text-slate-500 border-slate-800/70'
                  }`}
                >
                  <span>{unlocked ? '✓' : '🔒'}</span>
                  <span>{getLocalizedText(st.shortTitle, locale)}</span>
                  <span className="text-[10px] opacity-75">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'warmup', 'standard', 'exam'] as const).map((diff) => {
                  const active = difficultyFilter === diff;
                  return (
                    <button
                      key={diff}
                      onClick={() => setDifficultyFilter(diff)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                        active
                          ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                          : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {diff === 'ALL' ? t.diffAll : getDifficultyLabel(diff, t)}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-3 px-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-rose-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyDue}
                    onChange={(e) => setOnlyDue(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-800 text-rose-500"
                  />
                  ↻ {t.onlyDueFilter} ({dueExercises.length})
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-amber-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyMistakes}
                    onChange={(e) => setOnlyMistakes(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-800 text-amber-500"
                  />
                  ⚠ {t.onlyMistakesFilter} ({mistakeExercises.length})
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyUnsolved}
                    onChange={(e) => setOnlyUnsolved(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-800 text-emerald-500"
                  />
                  {t.onlyUnsolved}
                </label>
              </div>
            </div>

            {/* Exercise Kind Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-800/80">
              {(
                [
                  { id: 'ALL', label: t.kindFilterAll },
                  { id: 'guided_proof', label: `🪜 ${t.kindGuidedProof}` },
                  { id: 'true_false', label: t.kindTrueFalse },
                  { id: 'multiple_choice', label: t.kindMultipleChoice },
                  { id: 'self_check', label: t.kindSelfCheck }
                ] as const
              ).map((k) => {
                const active = kindFilter === k.id;
                return (
                  <button
                    key={k.id}
                    onClick={() => setKindFilter(k.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      active
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                        : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {k.label}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedStageLocked ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-6 text-center space-y-2">
              <div className="text-2xl">🔒</div>
              <p className="text-xs sm:text-sm text-amber-200/90 max-w-md mx-auto">
                {t.chapterExerciseLocked}
              </p>
            </div>
          ) : filteredExercises.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs sm:text-sm text-slate-400">
              {unlockedExercises.length === 0 && course.exercises.length > 0
                ? t.chapterExerciseLocked
                : t.noExercisesYet}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredExercises.map((ex) => {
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
                    locale={locale}
                    t={t}
                    aiConfig={aiConfig}
                    aiContext={aiContext}
                    onRecordAttempt={onRecordAttempt}
                    onInspectCard={onInspectCard}
                    onInspectLean={setActiveLeanReceipt}
                    onAskAiExercise={onAskAiExercise}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: MASTERY CHALLENGE */}
      {subMode === 'mastery' && (
        <div className="space-y-4">
          {examQuestions.length === 0 ? (
            <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/25 p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-bold text-amber-300">
                  👑 {t.masteryChallengeTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {t.masteryChallengeDesc}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800">
                  ↻ {t.onlyDueFilter}: <b className="text-rose-300">{dueExercises.length}</b>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800">
                  📚 {t.examUnlockedOnly}: <b className="text-emerald-300">{unlockedExercises.length}</b>
                </span>
              </div>
              {unlockedExercises.length === 0 ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-xs sm:text-sm text-amber-200">
                  {t.examNotEnough}
                </div>
              ) : (
                <button
                  onClick={startMasteryChallenge}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition"
                >
                  👑 {t.startMasteryChallengeBtn}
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
            <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-amber-300">
                  {t.examSetupTitle}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {t.examUnlockedOnly}: {unlockedExercises.length} {t.exercisesTab}
                </p>
              </div>

              {unlockedExercises.length === 0 ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-xs sm:text-sm text-amber-200">
                  {t.examNotEnough}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-300">{t.examLengthLabel}</div>
                      <div className="flex gap-1.5">
                        {[4, 6, 10].map((n) => (
                          <button
                            key={n}
                            onClick={() => setExamLength(n)}
                            className={`flex-1 py-2 rounded-lg text-xs font-bold border transition ${
                              examLength === n
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-300">{t.examMixLabel}</div>
                      <div className="flex flex-col gap-1.5">
                        {(
                          [
                            ['balanced', t.examMixBalanced],
                            ['exam_only', t.examMixExamOnly]
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            onClick={() => setExamMix(val)}
                            className={`py-1.5 px-3 rounded-lg text-xs font-semibold border text-left transition ${
                              examMix === val
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-300">{t.examTimerLabel}</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[0, 15, 30, 45].map((mins) => (
                          <button
                            key={mins}
                            onClick={() => setExamTimerMin(mins)}
                            className={`py-1.5 rounded-lg text-xs font-semibold border transition ${
                              examTimerMin === mins
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                            }`}
                          >
                            {mins === 0 ? t.examTimerOff : `${mins} min`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={startMockExam}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/15 hover:brightness-110 transition"
                  >
                    ▶ {t.startExam}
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
      <LeanReceiptModal
        receipt={activeLeanReceipt}
        t={t}
        onClose={() => setActiveLeanReceipt(null)}
      />
    </div>
  );
}
