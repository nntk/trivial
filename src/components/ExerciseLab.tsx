import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, BookOpen, ChevronLeft, ChevronRight, Layers, Lock, ShieldAlert, Timer } from 'lucide-react';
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
import { getDueExercises, getUnlockedStageIds, isExerciseDue, isExerciseMistake } from '../utils/mastery';
import type { ExerciseAttemptPayload } from './exercises/exerciseHelpers';
import { PracticeActiveFilterChips, PracticeSearchPanel } from './exercises/PracticeSearchPanel';
import { ExerciseSubFallback } from './exercises/ExerciseSubFallback';
import { PracticeCard } from './exercises/PracticeCard';
import { ExamChallengeRunner } from './exercises/ExamChallengeRunner';
import { useExamChallenge } from './exercises/useExamChallenge';
import { MasteryChallengeSetupCard, MockExamSetupCard } from './exercises/ExamSetupPanels';
import { TodaySessionStrip } from './coach/TodaySessionStrip';
import type { TodaySessionPlan } from '../utils/studyCoach';
import { ModalShell } from './shared/ModalShell';
import type { UiTextMap } from '../i18n';

const LeanReceiptModal = lazy(() => import('./exercises/LeanReceiptModal').then((m) => ({ default: m.LeanReceiptModal })));
const FlashcardSprint = lazy(() => import('./exercises/FlashcardSprint').then((m) => ({ default: m.FlashcardSprint })));
const CounterexampleLab = lazy(() => import('./exercises/CounterexampleLab').then((m) => ({ default: m.CounterexampleLab })));
const VisualLabHost = lazy(() => import('./visuals/VisualLabHost').then((m) => ({ default: m.VisualLabHost })));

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
  t: UiTextMap;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  navSignal?: {
    subMode?: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam';
    stageId?: string;
    onlyDue?: boolean;
    targetExerciseId?: string;
    targetCardId?: string;
    targetDrillId?: string;
    targetHypId?: string;
    nonce: number;
  } | null;
  onConsumeNavSignal?: () => void;
  practiceSearchOpen?: boolean;
  onSetPracticeSearchOpen?: (open: boolean) => void;
  onSubModeChange?: (subMode: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam') => void;
  onActiveFilterCountChange?: (count: number) => void;
  resetEpoch?: number;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number | void;
  onRecordExamBatch: (
    attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
    mode: 'mock' | 'mastery',
    preRecordedXp?: number
  ) => void;
  onUpdateLatestExamHistory: (questions: PracticeExercise[], correctById: Record<string, boolean>, extraXp?: number) => void;
  onRecordCardRecall: (cardId: string, rating: SelfCheckConfidence) => void;
  onUpdateCardStage?: (cardId: string, nextStage: FlashcardMasteryStage) => void;
  onGuidedTierChange?: (exerciseId: string, tier: GuidedProofTier) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
  onMissCounterexample?: (key: string, tag: MisconceptionTag, sourceId: string) => void;
  onCompleteVisualChallenge?: (challengeKey: string, xpReward?: number) => void;
  onStartTodaySession?: () => void;
  onSolveCounterexample: (key: string, xp: number, label: string) => void;
  onInspectCard: (cardId: string) => void;
  onAskAiExercise: (exercise: PracticeExercise, prompt?: string, handoff?: Omit<AiTutorHandoffPayload, 'nonce'>) => void;
  onAskAiCard?: (card: MathCard, prompt: string) => void;
  stagedCritiques?: StagedProofCritique[];
  onAcknowledgeCritique?: (critiqueId: string) => void;
  onDraftSnapshotChange?: (snap: { exerciseId: string; draftText: string; imageDataUrl: string | null }) => void;
}

export function ExerciseLab(props: ExerciseLabProps) {
  const {
    course, cardMap, unlockedSet, solvedExerciseIds, solvedCounterexampleKeys, missedCounterexampleKeys,
    masteryMap, cardRecall, flashcardStageByCard, guidedTierByExercise, completedVisualChallenges,
    todayPlan = null, sandboxMode, locale, t, aiConfig, aiContext, navSignal, onConsumeNavSignal,
    practiceSearchOpen = false, onSetPracticeSearchOpen, onSubModeChange, onActiveFilterCountChange,
    resetEpoch = 0, onRecordAttempt, onRecordExamBatch, onUpdateLatestExamHistory, onRecordCardRecall,
    onUpdateCardStage, onGuidedTierChange, onRecordMisconception, onMissCounterexample,
    onCompleteVisualChallenge, onStartTodaySession, onSolveCounterexample, onInspectCard,
    onAskAiExercise, onAskAiCard, stagedCritiques = [], onAcknowledgeCritique, onDraftSnapshotChange
  } = props;

  const [subMode, setSubMode] = useState<'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam'>('practice');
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
  const practiceSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [activeLeanReceipt, setActiveLeanReceipt] = useState<LeanVerification | null>(null);
  const [activeVisualLabId, setActiveVisualLabId] = useState<VisualLabId | null>(null);
  const [sessionAnsweredIds, setSessionAnsweredIds] = useState<Set<string>>(() => new Set());
  const [pendingScrollExerciseId, setPendingScrollExerciseId] = useState<string | null>(null);
  const [targetCardSignal, setTargetCardSignal] = useState<{ cardId: string; nonce: number } | null>(null);
  const [targetDrillSignal, setTargetDrillSignal] = useState<{
    drillId: string;
    hypId?: string;
    nonce: number;
  } | null>(null);

  const stageById = useMemo(() => {
    const map: Record<string, (typeof course.chapterStages)[number]> = {};
    course.chapterStages.forEach((s) => { map[s.id] = s; });
    return map;
  }, [course]);

  const unlockedStageIds = useMemo(() => getUnlockedStageIds(course, unlockedSet, sandboxMode), [course, unlockedSet, sandboxMode]);
  const exerciseCountByStage = useMemo(() => {
    const counts: Record<string, number> = {};
    course.exercises.forEach((ex) => { counts[ex.stageId] = (counts[ex.stageId] || 0) + 1; });
    return counts;
  }, [course.exercises]);
  const unlockedExercises = useMemo(() => course.exercises.filter((ex) => unlockedStageIds.has(ex.stageId)), [course.exercises, unlockedStageIds]);
  const dueExercises = useMemo(() => getDueExercises(course, unlockedStageIds, masteryMap), [course, unlockedStageIds, masteryMap]);
  const mistakeExercises = useMemo(() => unlockedExercises.filter((ex) => isExerciseMistake(masteryMap[ex.id])), [unlockedExercises, masteryMap]);

  const exam = useExamChallenge({
    courseId: course.courseId,
    subMode,
    unlockedExercises,
    dueExercises,
    solvedExerciseIds,
    masteryMap,
    onRecordAttempt,
    onRecordExamBatch
  });

  useEffect(() => { onSubModeChange?.(subMode); }, [subMode, onSubModeChange]);

  useEffect(() => {
    if (!practiceSearchOpen || subMode !== 'practice') return;
    const id = requestAnimationFrame(() => practiceSearchInputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [practiceSearchOpen, subMode]);

  useEffect(() => {
    if (subMode !== 'practice') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '/' && !isTyping && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        onSetPracticeSearchOpen?.(true);
        requestAnimationFrame(() => practiceSearchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subMode, onSetPracticeSearchOpen]);

  const activeFilterCount =
    (practiceSearch.trim() ? 1 : 0) + (selectedStageId !== 'ALL' ? 1 : 0) + (difficultyFilter !== 'ALL' ? 1 : 0) +
    (kindFilter !== 'ALL' ? 1 : 0) + (onlyDue ? 1 : 0) + (onlyMistakes ? 1 : 0) + (onlyUnsolved ? 1 : 0);

  useEffect(() => { onActiveFilterCountChange?.(activeFilterCount); }, [activeFilterCount, onActiveFilterCountChange]);

  const clearPracticeFilters = () => {
    setPracticeSearch(''); setSelectedStageId('ALL'); setDifficultyFilter('ALL'); setKindFilter('ALL');
    setOnlyDue(false); setOnlyMistakes(false); setOnlyUnsolved(false);
  };

  useEffect(() => {
    setSelectedStageId('ALL'); setDifficultyFilter('ALL'); setKindFilter('ALL');
    setOnlyUnsolved(false); setOnlyDue(false); setOnlyMistakes(false);
    setActiveVisualLabId(null); setPracticeSearch(''); setFocusIndex(0);
    setActiveLeanReceipt(null); setSessionAnsweredIds(new Set());
    setPendingScrollExerciseId(null); setTargetCardSignal(null); setTargetDrillSignal(null);
  }, [course.courseId]);

  useEffect(() => {
    setSessionAnsweredIds(new Set());
  }, [selectedStageId, difficultyFilter, kindFilter, onlyUnsolved, onlyDue, onlyMistakes, practiceSearch, navSignal?.nonce, resetEpoch]);

  const lastNavNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!navSignal || lastNavNonceRef.current === navSignal.nonce) return;
    lastNavNonceRef.current = navSignal.nonce;
    if (navSignal.subMode) setSubMode(navSignal.subMode);
    if (navSignal.stageId) setSelectedStageId(navSignal.stageId);
    else if (navSignal.subMode === 'practice') setSelectedStageId('ALL');
    setOnlyDue(Boolean(navSignal.onlyDue));
    setOnlyUnsolved(false); setOnlyMistakes(false); setPracticeSearch(''); setFocusIndex(0);
    setDifficultyFilter('ALL'); setKindFilter('ALL');
    if (navSignal.targetExerciseId) {
      setPendingScrollExerciseId(navSignal.targetExerciseId);
    }
    if (navSignal.targetCardId) {
      setTargetCardSignal({ cardId: navSignal.targetCardId, nonce: navSignal.nonce });
    }
    if (navSignal.targetDrillId) {
      setTargetDrillSignal({
        drillId: navSignal.targetDrillId,
        hypId: navSignal.targetHypId,
        nonce: navSignal.nonce
      });
    }
    if (navSignal.subMode === 'mastery' || navSignal.subMode === 'exam') {
      exam.clearExamSession();
    }
    onConsumeNavSignal?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navSignal]);

  const handlePracticeRecordAttempt = useCallback(
    (payload: ExerciseAttemptPayload): number | void => {
      setSessionAnsweredIds((prev) => {
        if (prev.has(payload.exercise.id)) return prev;
        const next = new Set(prev);
        next.add(payload.exercise.id);
        return next;
      });
      return onRecordAttempt(payload);
    },
    [onRecordAttempt]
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
  }, [course.exercises, selectedStageId, unlockedStageIds, difficultyFilter, kindFilter, onlyUnsolved, onlyDue, onlyMistakes, practiceSearch, locale, stageById, solvedExerciseIds, masteryMap, sessionAnsweredIds]);

  const clampedFocusIndex = Math.min(focusIndex, Math.max(0, filteredExercises.length - 1));
  useEffect(() => { setFocusIndex(0); setVisibleListCount(PRACTICE_PAGE_SIZE); }, [selectedStageId, difficultyFilter, kindFilter, onlyUnsolved, onlyDue, onlyMistakes, practiceSearch]);

  // Deep-link jump to a targeted exercise (from Today's Session)
  useEffect(() => {
    if (!pendingScrollExerciseId || subMode !== 'practice') return;
    const idx = filteredExercises.findIndex((ex) => ex.id === pendingScrollExerciseId);
    if (idx === -1) return;
    if (practiceLayout === 'focus') {
      setFocusIndex(idx);
      setPendingScrollExerciseId(null);
      return;
    }
    if (idx >= visibleListCount) {
      setVisibleListCount(idx + 3);
      return;
    }
    const targetId = pendingScrollExerciseId;
    setPendingScrollExerciseId(null);
    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-exercise-id="${CSS.escape ? CSS.escape(targetId) : targetId}"]`
      );
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [pendingScrollExerciseId, subMode, filteredExercises, practiceLayout, visibleListCount]);

  useEffect(() => {
    if (subMode !== 'practice' || practiceLayout !== 'focus' || filteredExercises.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') setFocusIndex((i) => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight') setFocusIndex((i) => Math.min(filteredExercises.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subMode, practiceLayout, filteredExercises.length]);

  const selectedStageLocked = selectedStageId !== 'ALL' && !unlockedStageIds.has(selectedStageId);

  const renderPracticeCard = (ex: PracticeExercise) => {
    const st = stageById[ex.stageId];
    return (
      <PracticeCard
        key={ex.id}
        exercise={ex}
        stageLabel={st ? getLocalizedText(st.shortTitle, locale) : ex.stageId}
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
        stagedCritique={stagedCritiques.find((c) => c.courseId === course.courseId && c.exerciseId === ex.id) || null}
        onAcknowledgeStagedCritique={onAcknowledgeCritique}
        onDraftSnapshotChange={onDraftSnapshotChange}
      />
    );
  };

  const renderActiveExamOrChallenge = () => (
    <ExamChallengeRunner
      examModeKind={exam.examModeKind}
      examQuestions={exam.examQuestions}
      examAnswers={exam.examAnswers}
      examSelfGrades={exam.examSelfGrades}
      examSubmitted={exam.examSubmitted}
      examTimerMin={exam.examTimerMin}
      secondsLeft={exam.secondsLeft}
      examSessionNonce={exam.examSessionNonce}
      stageById={stageById}
      cardMap={cardMap}
      solvedExerciseIds={solvedExerciseIds}
      masteryMap={masteryMap}
      locale={locale}
      t={t}
      aiConfig={aiConfig}
      aiContext={aiContext}
      onSubmit={exam.submitChallengeOrExam}
      onExit={exam.clearExamSession}
      onSelectAnswer={(id, answer) => exam.setExamAnswers((prev) => ({ ...prev, [id]: answer }))}
      onSetSelfGrade={(id, confidence) => exam.setExamSelfGrades((prev) => ({ ...prev, [id]: confidence }))}
      onRecordGuidedProofAttempt={exam.handleRecordGuidedProofAttempt}
      onRecordMisconception={onRecordMisconception}
      onRecordAttempt={onRecordAttempt}
      onUpdateLatestExamHistory={onUpdateLatestExamHistory}
      onInspectLean={setActiveLeanReceipt}
      onAskAiExercise={onAskAiExercise}
    />
  );

  return (
    <>
      {subMode === 'practice' && practiceSearchOpen && (
        <PracticeSearchPanel
          inputRef={practiceSearchInputRef}
          practiceSearch={practiceSearch}
          practiceLayout={practiceLayout}
          stages={course.chapterStages}
          selectedStageId={selectedStageId}
          unlockedStageIds={unlockedStageIds}
          exerciseCountByStage={exerciseCountByStage}
          totalUnlockedCount={unlockedExercises.length}
          difficultyFilter={difficultyFilter}
          kindFilter={kindFilter}
          onlyDue={onlyDue}
          onlyMistakes={onlyMistakes}
          onlyUnsolved={onlyUnsolved}
          dueCount={dueExercises.length}
          mistakeCount={mistakeExercises.length}
          activeFilterCount={activeFilterCount}
          locale={locale}
          t={t}
          onSearchChange={setPracticeSearch}
          onSelectLayout={setPracticeLayout}
          onSelectStage={setSelectedStageId}
          onSelectDifficulty={setDifficultyFilter}
          onSelectKind={setKindFilter}
          onToggleDue={() => setOnlyDue((v) => !v)}
          onToggleMistakes={() => setOnlyMistakes((v) => !v)}
          onToggleUnsolved={() => setOnlyUnsolved((v) => !v)}
          onClearAll={clearPracticeFilters}
          onClose={() => onSetPracticeSearchOpen?.(false)}
        />
      )}

      <div className="max-w-5xl mx-auto px-3 sm:px-5 py-4 sm:py-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-ink">{t.exercisesTab}</h2>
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
                  badge: dueExercises.length > 0 ? (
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
                    exam.clearExamSession();
                    if (mode.id !== 'practice') onSetPracticeSearchOpen?.(false);
                  }}
                  className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active ? 'bg-elevated text-ink font-semibold border border-line shadow-sm' : 'text-ink-muted hover:text-ink border border-transparent'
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

        {todayPlan && onStartTodaySession && todayPlan.items.length > 0 && (
          <TodaySessionStrip plan={todayPlan} t={t} onStartSession={onStartTodaySession} />
        )}

        {subMode === 'flashcards' && (
          <Suspense fallback={<ExerciseSubFallback />}>
            <FlashcardSprint
              course={course}
              unlockedSet={unlockedSet}
              cardRecall={cardRecall}
              flashcardStageByCard={flashcardStageByCard}
              targetCardSignal={targetCardSignal}
              locale={locale}
              t={t}
              onRecordCardRecall={onRecordCardRecall}
              onUpdateCardStage={onUpdateCardStage}
              onRecordMisconception={onRecordMisconception}
              onAskAiCard={onAskAiCard}
            />
          </Suspense>
        )}

        {subMode === 'counterexamples' && (
          <Suspense fallback={<ExerciseSubFallback />}>
            <CounterexampleLab
              course={course}
              cardMap={cardMap}
              solvedCounterexampleKeys={solvedCounterexampleKeys}
              missedCounterexampleKeys={missedCounterexampleKeys}
              targetDrillSignal={targetDrillSignal}
              locale={locale}
              t={t}
              onInspectCard={onInspectCard}
              onSolveCounterexample={onSolveCounterexample}
              onMissCounterexample={onMissCounterexample}
            />
          </Suspense>
        )}

        {subMode === 'practice' && (
          <div className="space-y-3.5">
            {!practiceSearchOpen && activeFilterCount > 0 && (
              <PracticeActiveFilterChips
                searchQuery={practiceSearch}
                selectedStageLabel={selectedStageId !== 'ALL' && stageById[selectedStageId] ? getLocalizedText(stageById[selectedStageId].shortTitle, locale) : null}
                difficultyFilter={difficultyFilter}
                kindFilter={kindFilter}
                onlyDue={onlyDue}
                onlyMistakes={onlyMistakes}
                onlyUnsolved={onlyUnsolved}
                resultCount={filteredExercises.length}
                t={t}
                onClearSearch={() => setPracticeSearch('')}
                onClearStage={() => setSelectedStageId('ALL')}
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
                <p className="text-xs sm:text-sm text-ink-secondary max-w-md mx-auto">{t.chapterExerciseLocked}</p>
              </div>
            ) : filteredExercises.length === 0 ? (
              <div className="rounded-2xl border border-line-subtle bg-surface p-8 text-center space-y-2">
                <p className="text-xs sm:text-sm text-ink-muted">
                  {unlockedExercises.length === 0 && course.exercises.length > 0 ? t.chapterExerciseLocked : t.noExercisesYet}
                </p>
                {activeFilterCount > 0 && (
                  <button type="button" onClick={clearPracticeFilters} className="text-xs font-medium text-brand-text hover:underline">
                    {t.clearFiltersBtn || 'Clear filters'}
                  </button>
                )}
              </div>
            ) : practiceLayout === 'focus' ? (
              filteredExercises[clampedFocusIndex] && (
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
                      onClick={() => setFocusIndex((i) => Math.min(filteredExercises.length - 1, i + 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-subtle hover:bg-elevated disabled:opacity-40 border border-line-subtle text-ink-secondary hover:text-ink font-medium transition"
                    >
                      <span>{t.tourNextBtn}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {renderPracticeCard(filteredExercises[clampedFocusIndex])}
                </div>
              )
            ) : (
              <div className="space-y-4">
                {filteredExercises.slice(0, visibleListCount).map(renderPracticeCard)}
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

        {subMode === 'mastery' && (
          <div className="space-y-4">
            {exam.examQuestions.length === 0 ? (
              <MasteryChallengeSetupCard
                dueCount={dueExercises.length}
                unlockedCount={unlockedExercises.length}
                t={t}
                onStart={exam.startMasteryChallenge}
              />
            ) : (
              renderActiveExamOrChallenge()
            )}
          </div>
        )}

        {subMode === 'exam' && (
          <div className="space-y-4">
            {exam.examQuestions.length === 0 ? (
              <MockExamSetupCard
                unlockedCount={unlockedExercises.length}
                examLength={exam.examLength}
                examMix={exam.examMix}
                examTimerMin={exam.examTimerMin}
                t={t}
                onSetLength={exam.setExamLength}
                onSetMix={exam.setExamMix}
                onSetTimer={exam.setExamTimerMin}
                onStart={exam.startMockExam}
              />
            ) : (
              renderActiveExamOrChallenge()
            )}
          </div>
        )}

        {activeLeanReceipt && (
          <Suspense fallback={null}>
            <LeanReceiptModal receipt={activeLeanReceipt} t={t} onClose={() => setActiveLeanReceipt(null)} />
          </Suspense>
        )}

        {activeVisualLabId && onCompleteVisualChallenge && (
          <ModalShell
            open={Boolean(activeVisualLabId)}
            onClose={() => setActiveVisualLabId(null)}
            ariaLabel={t.openVisualLabBtn || 'Visual Lab'}
            dialogClassName="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
          >
            <Suspense fallback={<ExerciseSubFallback />}>
              <VisualLabHost
                labId={activeVisualLabId}
                completedChallenges={completedVisualChallenges ?? new Set()}
                t={t}
                onCompleteChallenge={onCompleteVisualChallenge}
                onClose={() => setActiveVisualLabId(null)}
              />
            </Suspense>
          </ModalShell>
        )}
      </div>
    </>
  );
}
