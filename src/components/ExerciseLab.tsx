import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutList,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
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
  FlashcardMasteryStage,
  GuidedProofTier,
  LeanVerification,
  Locale,
  MathCard,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence,
  StagedProofCritique,
  VisualLabId
} from '../types';
import { getLocalizedText } from '../utils/helpers';
import {
  getDueExercises,
  getMasteryLevel,
  getUnlockedStageIds,
  isExerciseDue,
  isExerciseMistake
} from '../utils/mastery';
import {
  type ExerciseAttemptPayload,
  shuffleArray
} from './exercises/exerciseHelpers';
import {
  PracticeActiveFilterChips,
  PracticeFilterPopover
} from './exercises/PracticeFilterPopover';
import { ExerciseSubFallback } from './exercises/ExerciseSubFallback';
import { PracticeCard } from './exercises/PracticeCard';
import { ExamChallengeRunner } from './exercises/ExamChallengeRunner';
const LeanReceiptModal = lazy(() =>
  import('./exercises/LeanReceiptModal').then((m) => ({ default: m.LeanReceiptModal }))
);
const FlashcardSprint = lazy(() =>
  import('./exercises/FlashcardSprint').then((m) => ({ default: m.FlashcardSprint }))
);
const CounterexampleLab = lazy(() =>
  import('./exercises/CounterexampleLab').then((m) => ({ default: m.CounterexampleLab }))
);
const VisualLabHost = lazy(() =>
  import('./visuals/VisualLabHost').then((m) => ({ default: m.VisualLabHost }))
);
import { TodaySessionStrip } from './coach/TodaySessionStrip';
import type { TodaySessionPlan } from '../utils/studyCoach';
import { useWakeLock } from '../utils/pwa';

const PRACTICE_PAGE_SIZE = 15;

export type { ExerciseAttemptPayload };

export interface ExerciseLabProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedSet: Set<string>;
  solvedExerciseIds: Set<string>;
  solvedCounterexampleKeys: Set<string>;
  missedCounterexampleKeys?: Set<string>;
  masteryMap: Record<string, ExerciseMasteryRecord>;
  cardRecall: Record<string, CardRecallRecord>;
  flashcardStageByCard?: Record<string, FlashcardMasteryStage>;
  guidedTierByExercise?: Record<string, GuidedProofTier>;
  completedVisualChallenges?: Set<string>;
  todayPlan?: TodaySessionPlan | null;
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
  onUpdateCardStage?: (cardId: string, nextStage: FlashcardMasteryStage) => void;
  onGuidedTierChange?: (exerciseId: string, tier: GuidedProofTier) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
  onMissCounterexample?: (key: string, tag: MisconceptionTag, sourceId: string) => void;
  onCompleteVisualChallenge?: (challengeKey: string, xpReward?: number) => void;
  onStartTodaySession?: () => void;
  onSolveCounterexample: (key: string, xp: number, label: string) => void;
  onInspectCard: (cardId: string) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
  onAskAiCard?: (card: MathCard, prompt: string) => void;
  stagedCritiques?: StagedProofCritique[];
  onAcknowledgeCritique?: (critiqueId: string) => void;
  onDraftSnapshotChange?: (snap: {
    exerciseId: string;
    draftText: string;
    imageDataUrl: string | null;
  }) => void;
}



export function ExerciseLab({
  course,
  cardMap,
  unlockedSet,
  solvedExerciseIds,
  solvedCounterexampleKeys,
  missedCounterexampleKeys,
  masteryMap,
  cardRecall,
  flashcardStageByCard,
  guidedTierByExercise,
  completedVisualChallenges,
  todayPlan = null,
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
  onUpdateCardStage,
  onGuidedTierChange,
  onRecordMisconception,
  onMissCounterexample,
  onCompleteVisualChallenge,
  onStartTodaySession,
  onSolveCounterexample,
  onInspectCard,
  onAskAiExercise,
  onAskAiCard,
  stagedCritiques = [],
  onAcknowledgeCritique,
  onDraftSnapshotChange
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
  const [activeVisualLabId, setActiveVisualLabId] = useState<VisualLabId | null>(null);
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
  const lastNavNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!navSignal || lastNavNonceRef.current === navSignal.nonce) return;
    lastNavNonceRef.current = navSignal.nonce;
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
  }, [navSignal]);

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

  const handleRecordGuidedProofAttempt = (
    q: PracticeExercise,
    correct: boolean,
    effectiveHintsUsed: number
  ) => {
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
  };

  const renderActiveExamOrChallenge = () => (
    <ExamChallengeRunner
      examModeKind={examModeKind}
      examQuestions={examQuestions}
      examAnswers={examAnswers}
      examSelfGrades={examSelfGrades}
      examSubmitted={examSubmitted}
      examTimerMin={examTimerMin}
      secondsLeft={secondsLeft}
      examSessionNonce={examSessionNonce}
      stageById={stageById}
      cardMap={cardMap}
      solvedExerciseIds={solvedExerciseIds}
      masteryMap={masteryMap}
      locale={locale}
      t={t}
      aiConfig={aiConfig}
      aiContext={aiContext}
      onSubmit={submitChallengeOrExam}
      onExit={() => setExamQuestions([])}
      onSelectAnswer={(id, answer) => setExamAnswers((prev) => ({ ...prev, [id]: answer }))}
      onSetSelfGrade={(id, correct) => setExamSelfGrades((prev) => ({ ...prev, [id]: correct }))}
      onRecordGuidedProofAttempt={handleRecordGuidedProofAttempt}
      onRecordAttempt={onRecordAttempt}
      onUpdateLatestExamHistory={onUpdateLatestExamHistory}
      onInspectLean={(receipt) => setActiveLeanReceipt(receipt)}
      onAskAiExercise={onAskAiExercise}
    />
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

      {/* Compact 1-click Study Coach Launch Strip */}
      {todayPlan && onStartTodaySession && todayPlan.items.length > 0 && (
        <TodaySessionStrip plan={todayPlan} t={t} onStartSession={onStartTodaySession} />
      )}

      {/* MODE 1B: GRIMOIRE FLASHCARDS */}
      {subMode === 'flashcards' && (
        <Suspense fallback={<ExerciseSubFallback />}>
          <FlashcardSprint
            course={course}
            unlockedSet={unlockedSet}
            cardRecall={cardRecall}
            flashcardStageByCard={flashcardStageByCard}
            locale={locale}
            t={t}
            onRecordCardRecall={onRecordCardRecall}
            onUpdateCardStage={onUpdateCardStage}
            onRecordMisconception={onRecordMisconception}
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
            missedCounterexampleKeys={missedCounterexampleKeys}
            locale={locale}
            t={t}
            onInspectCard={onInspectCard}
            onSolveCounterexample={onSolveCounterexample}
            onMissCounterexample={onMissCounterexample}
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
              <PracticeFilterPopover
                difficultyFilter={difficultyFilter}
                kindFilter={kindFilter}
                onlyDue={onlyDue}
                onlyMistakes={onlyMistakes}
                onlyUnsolved={onlyUnsolved}
                dueCount={dueExercises.length}
                mistakeCount={mistakeExercises.length}
                activeFilterCount={activeFilterCount}
                t={t}
                onSelectDifficulty={setDifficultyFilter}
                onSelectKind={setKindFilter}
                onToggleDue={() => setOnlyDue((v) => !v)}
                onToggleMistakes={() => setOnlyMistakes((v) => !v)}
                onToggleUnsolved={() => setOnlyUnsolved((v) => !v)}
                onClearAll={clearPracticeFilters}
                onClose={() => setShowFilterPopover(false)}
              />
            )}
          </div>

          {/* Active Filter Chips (only shown when ≥ 1 filter is active) */}
          {activeFilterCount > 0 && (
            <PracticeActiveFilterChips
              difficultyFilter={difficultyFilter}
              kindFilter={kindFilter}
              onlyDue={onlyDue}
              onlyMistakes={onlyMistakes}
              onlyUnsolved={onlyUnsolved}
              resultCount={filteredExercises.length}
              t={t}
              onClearDifficulty={() => setDifficultyFilter('ALL')}
              onClearKind={() => setKindFilter('ALL')}
              onClearDue={() => setOnlyDue(false)}
              onClearMistakes={() => setOnlyMistakes(false)}
              onClearUnsolved={() => setOnlyUnsolved(false)}
              onClearAll={clearPracticeFilters}
            />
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
                    guidedTier={guidedTierByExercise?.[ex.id] ?? 'scaffolded'}
                    resetEpoch={resetEpoch}
                    locale={locale}
                    t={t}
                    aiConfig={aiConfig}
                    aiContext={aiContext}
                    onRecordAttempt={handlePracticeRecordAttempt}
                    onGuidedTierChange={onGuidedTierChange}
                    onRecordMisconception={onRecordMisconception}
                    onOpenVisualLab={onCompleteVisualChallenge ? setActiveVisualLabId : undefined}
                    onInspectCard={onInspectCard}
                    onInspectLean={setActiveLeanReceipt}
                    onAskAiExercise={onAskAiExercise}
                    stagedCritique={
                      stagedCritiques.find(
                        (c) => c.courseId === course.courseId && c.exerciseId === ex.id
                      ) || null
                    }
                    onAcknowledgeStagedCritique={onAcknowledgeCritique}
                    onDraftSnapshotChange={onDraftSnapshotChange}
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
                    guidedTier={guidedTierByExercise?.[ex.id] ?? 'scaffolded'}
                    resetEpoch={resetEpoch}
                    locale={locale}
                    t={t}
                    aiConfig={aiConfig}
                    aiContext={aiContext}
                    onRecordAttempt={handlePracticeRecordAttempt}
                    onGuidedTierChange={onGuidedTierChange}
                    onRecordMisconception={onRecordMisconception}
                    onOpenVisualLab={onCompleteVisualChallenge ? setActiveVisualLabId : undefined}
                    onInspectCard={onInspectCard}
                    onInspectLean={setActiveLeanReceipt}
                    onAskAiExercise={onAskAiExercise}
                    stagedCritique={
                      stagedCritiques.find(
                        (c) => c.courseId === course.courseId && c.exerciseId === ex.id
                      ) || null
                    }
                    onAcknowledgeStagedCritique={onAcknowledgeCritique}
                    onDraftSnapshotChange={onDraftSnapshotChange}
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

      {/* Lazy-Loaded Interactive Visual Lab Modal */}
      {activeVisualLabId && onCompleteVisualChallenge && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setActiveVisualLabId(null)}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <Suspense fallback={<ExerciseSubFallback />}>
              <VisualLabHost
                labId={activeVisualLabId}
                completedChallenges={completedVisualChallenges ?? new Set()}
                t={t}
                onCompleteChallenge={onCompleteVisualChallenge}
                onClose={() => setActiveVisualLabId(null)}
              />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
}
