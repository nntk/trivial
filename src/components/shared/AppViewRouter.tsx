import { lazy, Suspense } from 'react';
import { Compass } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  AppView,
  CourseData,
  CourseProgressState,
  FlashcardMasteryStage,
  GuidedProofTier,
  Locale,
  MathCard,
  MisconceptionTag,
  PracticeExercise,
  ProofBoss,
  SelfCheckConfidence,
  StagedProofCritique,
  SynthesisRecipe
} from '../../types';
import type { TodaySessionPlan } from '../../utils/studyCoach';
import { getLocalizedText } from '../../utils/helpers';
import { AtelierView, type SynthesisBanner } from '../AtelierView';
import type { ExerciseAttemptPayload } from '../ExerciseLab';
import type { ExerciseNavSignal } from '../../hooks/usePwaLifecycle';
import { ErrorBoundary } from '../ErrorBoundary';
import { ViewLoadingFallback } from './ViewLoadingFallback';

const BossRoster = lazy(() =>
  import('../BossRoster').then((m) => ({ default: m.BossRoster }))
);
const BossArena = lazy(() =>
  import('../BossArena').then((m) => ({ default: m.BossArena }))
);
const ExerciseLab = lazy(() =>
  import('../ExerciseLab').then((m) => ({ default: m.ExerciseLab }))
);
const MasteryDashboard = lazy(() =>
  import('../MasteryDashboard').then((m) => ({ default: m.MasteryDashboard }))
);
const TheoremGraph = lazy(() =>
  import('../TheoremGraph').then((m) => ({ default: m.TheoremGraph }))
);

export interface AppViewRouterProps {
  view: AppView;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  recipeByOutput: Record<string, SynthesisRecipe>;
  activeProgress: CourseProgressState;
  unlockedSet: Set<string>;
  defeatedSet: Set<string>;
  solvedExerciseSet: Set<string>;
  solvedCounterexampleSet: Set<string>;
  missedCounterexampleSet: Set<string>;
  completedVisualSet: Set<string>;
  unlockedCollectible: number;
  totalCollectible: number;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
  activeStageIndex: number;
  allChaptersCleared: boolean;
  detailsReady: boolean;
  detailsError: string | null;
  retryDetailsLoad: () => void;
  locale: Locale;
  t: Record<string, string>;
  activeBoss: ProofBoss | null;
  setActiveBossId: (id: string | null) => void;
  setView: (view: AppView) => void;
  setExerciseNavSignal: (sig: ExerciseNavSignal | null) => void;
  exerciseNavSignal: ExerciseNavSignal | null;
  atelierSearchOpen: boolean;
  setAtelierSearchOpen: (open: boolean) => void;
  setAtelierFilterCount: (n: number) => void;
  practiceSearchOpen: boolean;
  setPracticeSearchOpen: (open: boolean) => void;
  setPracticeFilterCount: (n: number) => void;
  setExerciseSubMode: (
    mode: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam'
  ) => void;
  courseResetEpoch: number;
  guideSeen: boolean;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onStartTour: () => void;
  onDismissWelcome: () => void;
  todayPlan: TodaySessionPlan | null;
  onStartTodaySession: () => void;
  slotA: string | null;
  slotB: string | null;
  synthFx: 'idle' | 'success' | 'fizzle';
  banner: SynthesisBanner;
  hintCardId: string | null;
  recentlyUnlockedIds: string[];
  resetFiltersNonce: number;
  targetRecipe: SynthesisRecipe | null;
  targetCard: MathCard | null;
  targetIndex: number;
  totalTargets: number;
  atelierHintTier: 0 | 1 | 2 | 3;
  atelierHintText: string | null;
  onPlaceInSlot: (cardId: string, preferred?: 'A' | 'B') => void;
  onClearSlotA: () => void;
  onClearSlotB: () => void;
  onClearBothSlots: () => void;
  onPrevTarget: () => void;
  onNextTarget: () => void;
  onAdvanceAtelierHint: () => void;
  onDismissBanner: () => void;
  onInspectCardDrawer: (state: {
    cardId: string;
    recipe: SynthesisRecipe | null;
    isNew: boolean;
  }) => void;
  onInspectCard: (cardId: string) => void;
  onLoadFromConstellation: (inputA: string, inputB?: string) => void;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  stagedCritiques: StagedProofCritique[];
  onAcknowledgeCritique: (id: string) => void;
  onDraftSnapshotChange: (snap: {
    exerciseId: string;
    draftText: string;
    imageDataUrl: string | null;
  }) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
  onAskAiCard: (card: MathCard, prompt?: string) => void;
  onAskAiBoss: (prompt?: string) => void;
  onOpenAiTutor: (prompt?: string) => void;
  onBossVictory: (bossId: string) => void;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number;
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
  onUpdateCardStage: (cardId: string, stage: FlashcardMasteryStage) => void;
  onGuidedTierChange: (exerciseId: string, tier: GuidedProofTier) => void;
  onRecordMisconception: (tag: MisconceptionTag, sourceId: string) => void;
  onMissCounterexample: (key: string, tag?: MisconceptionTag, sourceId?: string) => void;
  onCompleteVisualChallenge: (challengeKey: string, xpReward?: number) => void;
  onSolveCounterexample: (key: string, xp: number, label: string) => void;
  onSetSemesterWeek: (week: number | null) => void;
}

export function AppViewRouter(props: AppViewRouterProps) {
  const {
    view,
    course,
    cardMap,
    recipeByOutput,
    activeProgress,
    unlockedSet,
    defeatedSet,
    solvedExerciseSet,
    solvedCounterexampleSet,
    missedCounterexampleSet,
    completedVisualSet,
    unlockedCollectible,
    totalCollectible,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    allChaptersCleared,
    detailsReady,
    detailsError,
    retryDetailsLoad,
    locale,
    t,
    activeBoss,
    setActiveBossId,
    setView,
    setExerciseNavSignal,
    exerciseNavSignal,
    onInspectCard
  } = props;

  return (
    <>
      {view === 'atelier' && (
        <ErrorBoundary
          label={t.atelierTab}
          resetKey={`${course.courseId}:atelier`}
          retryLabel={t.aiRetryBtn}
        >
          <AtelierView
            course={course}
            cardMap={cardMap}
            recipeByOutput={recipeByOutput}
            unlockedSet={unlockedSet}
            unlockedCollectible={unlockedCollectible}
            totalCollectible={totalCollectible}
            sandboxMode={sandboxMode}
            highestUnlockedStageIndex={highestUnlockedStageIndex}
            activeStageIndex={activeStageIndex}
            allChaptersCleared={allChaptersCleared}
            locale={locale}
            t={t}
            slotA={props.slotA}
            slotB={props.slotB}
            synthFx={props.synthFx}
            banner={props.banner}
            hintCardId={props.hintCardId}
            recentlyUnlockedIds={props.recentlyUnlockedIds}
            resetFiltersNonce={props.resetFiltersNonce}
            onPlaceInSlot={props.onPlaceInSlot}
            onClearSlotA={props.onClearSlotA}
            onClearSlotB={props.onClearSlotB}
            onClearBothSlots={props.onClearBothSlots}
            searchOpen={props.atelierSearchOpen}
            onSetSearchOpen={props.setAtelierSearchOpen}
            onActiveFilterCountChange={props.setAtelierFilterCount}
            onOpenSettings={props.onOpenSettings}
            showWelcomeBanner={!props.guideSeen}
            onOpenGuide={props.onOpenGuide}
            onStartTour={props.onStartTour}
            onDismissWelcome={props.onDismissWelcome}
            targetRecipe={props.targetRecipe}
            targetCard={props.targetCard}
            targetIndex={props.targetIndex}
            totalTargets={props.totalTargets}
            atelierHintTier={props.atelierHintTier}
            atelierHintText={props.atelierHintText}
            onPrevTarget={props.onPrevTarget}
            onNextTarget={props.onNextTarget}
            onAdvanceAtelierHint={props.onAdvanceAtelierHint}
            todayPlan={detailsReady ? props.todayPlan : null}
            onStartTodaySession={props.onStartTodaySession}
            onDismissBanner={props.onDismissBanner}
            onInspectCard={props.onInspectCardDrawer}
          />
        </ErrorBoundary>
      )}

      {view === 'constellation' && (
        <ErrorBoundary
          label={t.constellationTab}
          resetKey={`${course.courseId}:constellation`}
          retryLabel={t.aiRetryBtn}
        >
          <main className="flex-1 overflow-y-auto max-w-7xl w-full mx-auto px-3 sm:px-5 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-base sm:text-lg font-display font-bold text-ink flex items-center gap-2">
                <Compass className="w-4 h-4 text-axiom" />
                <span>{t.constellationTab}</span>
                <span className="text-ink-muted font-sans font-normal text-xs sm:text-sm hidden sm:inline">
                  · {getLocalizedText(course.title, locale)}
                </span>
              </h1>
              <div className="text-xs font-mono text-ink-secondary px-2.5 py-1 rounded-lg bg-surface border border-line-subtle">
                {unlockedCollectible}/{totalCollectible} {t.unlocked}
              </div>
            </div>
            <Suspense fallback={<ViewLoadingFallback />}>
              <TheoremGraph
                course={course}
                cardMap={cardMap}
                unlockedSet={unlockedSet}
                solvedSet={solvedExerciseSet}
                masteryMap={activeProgress.exerciseMastery}
                sandboxMode={sandboxMode}
                highestUnlockedStageIndex={highestUnlockedStageIndex}
                locale={locale}
                t={t}
                onInspectCard={onInspectCard}
                onPracticeStage={(stageId) => {
                  setView('exercises');
                  setExerciseNavSignal({
                    subMode: 'practice',
                    stageId,
                    onlyDue: false,
                    nonce: Date.now()
                  });
                }}
                onLoadIntoAtelier={props.onLoadFromConstellation}
                recentlyUnlockedId={props.recentlyUnlockedIds[0] || null}
                heightClass="h-[calc(100dvh-185px)] min-h-[500px]"
              />
            </Suspense>
          </main>
        </ErrorBoundary>
      )}

      {view === 'bosses' && activeBoss && (
        <ErrorBoundary
          label={t.bossesTab}
          resetKey={`${course.courseId}:boss:${activeBoss.id}`}
          retryLabel={t.aiRetryBtn}
        >
          <main className="flex-1 overflow-y-auto">
            <Suspense fallback={<ViewLoadingFallback />}>
              <BossArena
                boss={activeBoss}
                course={course}
                cardMap={cardMap}
                unlockedIds={unlockedSet}
                isAlreadyDefeated={defeatedSet.has(activeBoss.id)}
                locale={locale}
                t={t}
                onVictory={props.onBossVictory}
                onBack={() => setActiveBossId(null)}
                onRecordMisconception={props.onRecordMisconception}
                onAskAiBoss={props.onAskAiBoss}
              />
            </Suspense>
          </main>
        </ErrorBoundary>
      )}

      {view === 'bosses' && !activeBoss && (
        <ErrorBoundary
          label={t.bossesTab}
          resetKey={`${course.courseId}:bosses`}
          retryLabel={t.aiRetryBtn}
        >
          {!detailsReady ? (
            <ViewLoadingFallback
              error={detailsError}
              retryLabel={t.aiRetryBtn}
              onRetry={retryDetailsLoad}
            />
          ) : (
            <Suspense fallback={<ViewLoadingFallback />}>
              <BossRoster
                course={course}
                cardMap={cardMap}
                unlockedSet={unlockedSet}
                defeatedSet={defeatedSet}
                locale={locale}
                t={t}
                onSelectBoss={setActiveBossId}
              />
            </Suspense>
          )}
        </ErrorBoundary>
      )}

      {view === 'exercises' && (
        <ErrorBoundary
          label={t.exercisesTab}
          resetKey={`${course.courseId}:exercises`}
          retryLabel={t.aiRetryBtn}
        >
          <main className="flex-1">
            {!detailsReady ? (
              <ViewLoadingFallback
                error={detailsError}
                retryLabel={t.aiRetryBtn}
                onRetry={retryDetailsLoad}
              />
            ) : (
              <Suspense fallback={<ViewLoadingFallback />}>
                <ExerciseLab
                  course={course}
                  cardMap={cardMap}
                  unlockedSet={unlockedSet}
                  solvedExerciseIds={solvedExerciseSet}
                  solvedCounterexampleKeys={solvedCounterexampleSet}
                  missedCounterexampleKeys={missedCounterexampleSet}
                  masteryMap={activeProgress.exerciseMastery}
                  cardRecall={activeProgress.cardRecall || {}}
                  flashcardStageByCard={activeProgress.flashcardStageByCard}
                  guidedTierByExercise={activeProgress.guidedTierByExercise}
                  completedVisualChallenges={completedVisualSet}
                  todayPlan={props.todayPlan}
                  sandboxMode={sandboxMode}
                  locale={locale}
                  t={t}
                  aiConfig={props.aiConfig}
                  aiContext={props.aiContext}
                  navSignal={exerciseNavSignal}
                  onConsumeNavSignal={() => setExerciseNavSignal(null)}
                  practiceSearchOpen={props.practiceSearchOpen}
                  onSetPracticeSearchOpen={props.setPracticeSearchOpen}
                  onSubModeChange={props.setExerciseSubMode}
                  onActiveFilterCountChange={props.setPracticeFilterCount}
                  resetEpoch={props.courseResetEpoch}
                  onRecordAttempt={props.onRecordAttempt}
                  onRecordExamBatch={props.onRecordExamBatch}
                  onUpdateLatestExamHistory={props.onUpdateLatestExamHistory}
                  onRecordCardRecall={props.onRecordCardRecall}
                  onUpdateCardStage={props.onUpdateCardStage}
                  onGuidedTierChange={props.onGuidedTierChange}
                  onRecordMisconception={props.onRecordMisconception}
                  onMissCounterexample={props.onMissCounterexample}
                  onCompleteVisualChallenge={props.onCompleteVisualChallenge}
                  onStartTodaySession={props.onStartTodaySession}
                  onSolveCounterexample={props.onSolveCounterexample}
                  onInspectCard={onInspectCard}
                  onAskAiExercise={props.onAskAiExercise}
                  onAskAiCard={props.onAskAiCard}
                  stagedCritiques={props.stagedCritiques}
                  onAcknowledgeCritique={props.onAcknowledgeCritique}
                  onDraftSnapshotChange={props.onDraftSnapshotChange}
                />
              </Suspense>
            )}
          </main>
        </ErrorBoundary>
      )}

      {view === 'progress' && (
        <ErrorBoundary
          label={t.progressTab}
          resetKey={`${course.courseId}:progress`}
          retryLabel={t.aiRetryBtn}
        >
          <main className="flex-1 overflow-y-auto">
            {!detailsReady ? (
              <ViewLoadingFallback
                error={detailsError}
                retryLabel={t.aiRetryBtn}
                onRetry={retryDetailsLoad}
              />
            ) : (
              <Suspense fallback={<ViewLoadingFallback />}>
                <MasteryDashboard
                  course={course}
                  cardMap={cardMap}
                  progress={activeProgress}
                  locale={locale}
                  t={t}
                  onStartTodaySession={props.onStartTodaySession}
                  onStartReviewQueue={() => {
                    setView('exercises');
                    setExerciseNavSignal({
                      subMode: 'practice',
                      stageId: 'ALL',
                      onlyDue: true,
                      nonce: Date.now()
                    });
                  }}
                  onStartMasteryChallenge={() => {
                    setView('exercises');
                    setExerciseNavSignal({ subMode: 'mastery', nonce: Date.now() });
                  }}
                  onOpenFlashcards={() => {
                    setView('exercises');
                    setExerciseNavSignal({ subMode: 'flashcards', nonce: Date.now() });
                  }}
                  onOpenCounterexamples={() => {
                    setView('exercises');
                    setExerciseNavSignal({ subMode: 'counterexamples', nonce: Date.now() });
                  }}
                  onSetSemesterWeek={props.onSetSemesterWeek}
                  onPracticeStage={(stageId) => {
                    setView('exercises');
                    setExerciseNavSignal({
                      subMode: 'practice',
                      stageId,
                      onlyDue: false,
                      nonce: Date.now()
                    });
                  }}
                  onGoToAtelier={() => setView('atelier')}
                  onOpenConstellation={() => setView('constellation')}
                  onFightBoss={(bossId) => {
                    setView('bosses');
                    setActiveBossId(bossId);
                  }}
                  onInspectCard={onInspectCard}
                  onOpenAiTutor={props.onOpenAiTutor}
                />
              </Suspense>
            )}
          </main>
        </ErrorBoundary>
      )}
    </>
  );
}
