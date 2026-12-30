import { lazy, Suspense } from 'react';
import type {
  AiTutorConfig,
  AiTutorHandoffPayload,
  AppView,
  CompanionSyncConfig,
  CourseData,
  CourseProgressState,
  GitHubSyncConfig,
  GitHubSyncRuntimeStatus,
  Locale,
  MathCard,
  MisconceptionTag
} from '../../types';
import { useTrivialAppContext } from '../../context/useTrivialAppContext';
import type { TodaySessionPlan } from '../../utils/studyCoach';
import type { UnknownCoursesMap } from '../../utils/progress';
import type { CompanionConnectionStatus } from '../../hooks/useCompanionSync';
import type { GitHubPullResult, GitHubPushResult } from '../../utils/sync/githubRepoSync';
import type { DrawerState, PendingJustification } from '../../hooks/useAtelierSession';
import type { ExerciseNavSignal } from '../../hooks/usePwaLifecycle';
import type { XpToastItem } from '../../hooks/useFeedbackToasts';
import { DiscoveryDrawer } from '../DiscoveryDrawer';
import { ErrorBoundary } from '../ErrorBoundary';
import {
  ImportConfirmModal,
  ResetConfirmModal,
  SwUpdateBanner,
  XpToastStack
} from './AppModals';

const JustificationGateModal = lazy(() =>
  import('../atelier/JustificationGateModal').then((m) => ({
    default: m.JustificationGateModal
  }))
);
const TodaySessionRunner = lazy(() =>
  import('../coach/TodaySessionRunner').then((m) => ({ default: m.TodaySessionRunner }))
);
const SyncSettingsModal = lazy(() =>
  import('./SyncSettingsModal').then((m) => ({ default: m.SyncSettingsModal }))
);
const AiTutorDrawer = lazy(() =>
  import('../AiTutorDrawer').then((m) => ({ default: m.AiTutorDrawer }))
);
const OnboardingGuideModal = lazy(() =>
  import('../OnboardingGuideModal').then((m) => ({ default: m.OnboardingGuideModal }))
);
const UiTourOverlay = lazy(() =>
  import('../UiTourOverlay').then((m) => ({ default: m.UiTourOverlay }))
);

export interface PendingImportState {
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  locale?: Locale;
  localeUpdatedAt?: number;
  exportedAt?: string;
  githubSha?: string;
  githubEtag?: string;
}

export interface AppOverlayHostProps {
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  localeUpdatedAt?: number;
  downstreamCardsForDrawer: Array<{ card: MathCard; unlocked: boolean }>;
  todayPlan: TodaySessionPlan;
  todayCompletedIds: string[];
  onMarkTodayItemCompleted: (itemId: string) => void;
  onRefreshTodayPlan?: () => void;
  drawerState: DrawerState | null;
  setDrawerState: (next: DrawerState | null) => void;
  pendingJustification: PendingJustification | null;
  onPassJustification: (payload: PendingJustification) => void;
  onWrongJustification: (tag: MisconceptionTag | undefined, recipeId: string) => void;
  onCancelJustification: () => void;
  showTodaySession: boolean;
  onCloseTodaySession: () => void;
  aiDrawerOpen: boolean;
  aiPendingPrompt: string | null;
  aiPendingHandoff: AiTutorHandoffPayload | null;
  onCloseAiDrawer: () => void;
  onUpdateAiConfig: (next: AiTutorConfig) => void;
  onConsumeAiPrompt: () => void;
  onConsumeAiHandoff: () => void;
  onAskAiCard: (card: MathCard) => void;
  showSyncModal: boolean;
  onOpenSyncModal: () => void;
  onCloseSyncModal: () => void;
  companionConfig: CompanionSyncConfig;
  companionStatus: CompanionConnectionStatus;
  onUpdateCompanionConfig: (next: CompanionSyncConfig) => void;
  githubConfig: GitHubSyncConfig;
  githubSyncStatus: GitHubSyncRuntimeStatus;
  githubLastSyncedAt: number | null;
  githubLastError: string | null;
  githubPendingDirty: boolean;
  onUpdateGitHubConfig: (next: GitHubSyncConfig) => void;
  onGitHubSyncNow: (configOverride?: GitHubSyncConfig) => Promise<{ ok: boolean; msg: string }>;
  onGitHubManualPush: (configOverride?: GitHubSyncConfig) => Promise<GitHubPushResult>;
  onGitHubManualPull: (configOverride?: GitHubSyncConfig) => Promise<GitHubPullResult>;
  onApplyRemoteProgress: (
    nextProgress: Record<string, CourseProgressState>,
    nextLocale?: Locale,
    meta?: {
      exportedAt?: string;
      sha?: string;
      etag?: string;
      localeUpdatedAt?: number;
      unknownCourses?: UnknownCoursesMap;
    }
  ) => void;
  xpToasts: XpToastItem[];
  showGuideModal: boolean;
  onCloseGuideModal: () => void;
  onStartTourFromGuide: () => void;
  tourActive: boolean;
  onFinishTour: () => void;
  onNavigateView: (nextView: AppView) => void;
  onExerciseNavSignal: (sig: ExerciseNavSignal) => void;
  onCompleteVisualChallenge: (challengeKey: string, xpReward?: number) => void;
  swUpdateReg: ServiceWorkerRegistration | null;
  onApplySwUpdate: () => void;
  onDismissSwUpdate: () => void;
  pendingImport: PendingImportState | null;
  onCancelImport: () => void;
  onConfirmImport: () => void;
  showResetModal: boolean;
  onCancelReset: () => void;
  onConfirmReset: () => void;
}

export function AppOverlayHost(props: AppOverlayHostProps) {
  const {
    course,
    cardMap,
    recipeByOutput,
    activeProgress,
    completedVisualSet,
    locale,
    view,
    t,
    aiConfig,
    aiContext
  } = useTrivialAppContext();
  const {
    courses,
    progressByCourse,
    unknownCourses,
    localeUpdatedAt,
    downstreamCardsForDrawer,
    todayPlan,
    todayCompletedIds,
    onMarkTodayItemCompleted,
    onRefreshTodayPlan,
    drawerState,
    setDrawerState,
    pendingJustification,
    onPassJustification,
    onWrongJustification,
    onCancelJustification,
    showTodaySession,
    onCloseTodaySession,
    aiDrawerOpen,
    aiPendingPrompt,
    aiPendingHandoff,
    onCloseAiDrawer,
    onUpdateAiConfig,
    onConsumeAiPrompt,
    onConsumeAiHandoff,
    onAskAiCard,
    showSyncModal,
    onOpenSyncModal,
    onCloseSyncModal,
    companionConfig,
    companionStatus,
    onUpdateCompanionConfig,
    githubConfig,
    githubSyncStatus,
    githubLastSyncedAt,
    githubLastError,
    githubPendingDirty,
    onUpdateGitHubConfig,
    onGitHubSyncNow,
    onGitHubManualPush,
    onGitHubManualPull,
    onApplyRemoteProgress,
    xpToasts,
    showGuideModal,
    onCloseGuideModal,
    onStartTourFromGuide,
    tourActive,
    onFinishTour,
    onNavigateView,
    onExerciseNavSignal,
    onCompleteVisualChallenge,
    swUpdateReg,
    onApplySwUpdate,
    onDismissSwUpdate,
    pendingImport,
    onCancelImport,
    onConfirmImport,
    showResetModal,
    onCancelReset,
    onConfirmReset
  } = props;

  const inspectCard = (cardId: string) =>
    setDrawerState({
      cardId,
      recipe: recipeByOutput[cardId] || null,
      isNew: false
    });

  return (
    <>
      <ErrorBoundary
        label={t.inspectBtn || 'Inspect'}
        resetKey={`${course.courseId}:drawer:${drawerState?.cardId || ''}`}
        retryLabel={t.aiRetryBtn}
      >
        <DiscoveryDrawer
          card={drawerState ? cardMap[drawerState.cardId] || null : null}
          recipe={drawerState ? drawerState.recipe : null}
          isNew={drawerState ? drawerState.isNew : false}
          unlockedStage={drawerState ? drawerState.unlockedStage || null : null}
          allStagesCleared={drawerState ? Boolean(drawerState.allStagesCleared) : false}
          downstreamCards={downstreamCardsForDrawer}
          cardMap={cardMap}
          completedVisualChallenges={completedVisualSet}
          locale={locale}
          t={t}
          onClose={() => setDrawerState(null)}
          onCompleteVisualChallenge={onCompleteVisualChallenge}
          onAskAi={onAskAiCard}
        />
      </ErrorBoundary>

      {pendingJustification &&
        cardMap[pendingJustification.cardId] &&
        cardMap[pendingJustification.recipe.inputs[0]] &&
        cardMap[pendingJustification.recipe.inputs[1]] && (
          <ErrorBoundary
            label={t.justificationGateTitle || 'Justification Check'}
            resetKey={pendingJustification.recipe.id}
            retryLabel={t.aiRetryBtn}
          >
            <Suspense fallback={null}>
              <JustificationGateModal
                recipe={pendingJustification.recipe}
                outputCard={cardMap[pendingJustification.cardId]}
                inputCardA={cardMap[pendingJustification.recipe.inputs[0]]}
                inputCardB={cardMap[pendingJustification.recipe.inputs[1]]}
                locale={locale}
                t={t}
                onPass={() => onPassJustification(pendingJustification)}
                onWrongAttempt={(tag) => onWrongJustification(tag, pendingJustification.recipe.id)}
                onCancel={onCancelJustification}
              />
            </Suspense>
          </ErrorBoundary>
        )}

      {showTodaySession && (
        <ErrorBoundary
          label={t.todaySessionTitle || "Today's Session"}
          resetKey={`${course.courseId}:today`}
          retryLabel={t.aiRetryBtn}
        >
          <Suspense fallback={null}>
            <TodaySessionRunner
            plan={todayPlan}
            course={course}
            cardMap={cardMap}
            completedItemIds={todayCompletedIds}
            locale={locale}
            t={t}
            onMarkItemCompleted={onMarkTodayItemCompleted}
            onRefreshPlan={onRefreshTodayPlan}
            onOpenFlashcards={(cardId) => {
              onNavigateView('exercises');
              onExerciseNavSignal({
                subMode: 'flashcards',
                targetCardId: cardId,
                nonce: Date.now()
              });
            }}
            onOpenCounterexamples={(drillId, hypId) => {
              onNavigateView('exercises');
              onExerciseNavSignal({
                subMode: 'counterexamples',
                targetDrillId: drillId,
                targetHypId: hypId,
                nonce: Date.now()
              });
            }}
            onOpenExercise={(stageId, exerciseId) => {
              onNavigateView('exercises');
              onExerciseNavSignal({
                subMode: 'practice',
                stageId,
                onlyDue: false,
                targetExerciseId: exerciseId,
                nonce: Date.now()
              });
            }}
            onInspectCard={inspectCard}
            onClose={onCloseTodaySession}
          />
        </Suspense>
        </ErrorBoundary>
      )}

      {aiDrawerOpen && (
        <ErrorBoundary label={t.aiTutorTitle} resetKey={`${course.courseId}:ai`} retryLabel={t.aiRetryBtn}>
          <Suspense fallback={null}>
            <AiTutorDrawer
              isOpen={aiDrawerOpen}
              config={aiConfig}
              context={aiContext}
              progress={activeProgress}
              companionStatus={companionStatus}
              pendingPrompt={aiPendingPrompt}
              pendingHandoff={aiPendingHandoff}
              t={t}
              onClose={onCloseAiDrawer}
              onUpdateConfig={onUpdateAiConfig}
              onOpenSyncModal={onOpenSyncModal}
              onConsumePendingPrompt={onConsumeAiPrompt}
              onConsumePendingHandoff={onConsumeAiHandoff}
              onInspectCard={inspectCard}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showSyncModal && (
        <ErrorBoundary
          label={t.syncModalTitle || 'Cloud & MCP Sync'}
          resetKey={`${course.courseId}:sync`}
          retryLabel={t.aiRetryBtn}
        >
          <Suspense fallback={null}>
            <SyncSettingsModal
              open={showSyncModal}
              onClose={onCloseSyncModal}
              companionConfig={companionConfig}
              companionStatus={companionStatus}
              onUpdateCompanionConfig={onUpdateCompanionConfig}
              githubConfig={githubConfig}
              githubSyncStatus={githubSyncStatus}
              githubLastSyncedAt={githubLastSyncedAt}
              githubLastError={githubLastError}
              githubPendingDirty={githubPendingDirty}
              onUpdateGitHubConfig={onUpdateGitHubConfig}
              onGitHubSyncNow={onGitHubSyncNow}
              onGitHubManualPush={onGitHubManualPush}
              onGitHubManualPull={onGitHubManualPull}
              courses={courses}
              progressByCourse={progressByCourse}
              unknownCourses={unknownCourses}
              locale={locale}
              localeUpdatedAt={localeUpdatedAt}
              t={t}
              onApplyRemoteProgress={onApplyRemoteProgress}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <XpToastStack toasts={xpToasts} view={view} />

      {showGuideModal && (
        <ErrorBoundary label={t.guideModalTitle} resetKey={`${course.courseId}:guide`} retryLabel={t.aiRetryBtn}>
          <Suspense fallback={null}>
            <OnboardingGuideModal
              isOpen={showGuideModal}
              t={t}
              onClose={onCloseGuideModal}
              onStartTour={onStartTourFromGuide}
              onNavigateView={onNavigateView}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {tourActive && (
        <ErrorBoundary label={t.guideStartTourBtn} resetKey={`${course.courseId}:tour`} retryLabel={t.aiRetryBtn}>
          <Suspense fallback={null}>
            <UiTourOverlay
              isActive={tourActive}
              view={view}
              t={t}
              onSelectView={onNavigateView}
              onFinish={onFinishTour}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {swUpdateReg && (
        <SwUpdateBanner
          view={view}
          t={t}
          onApply={onApplySwUpdate}
          onDismiss={onDismissSwUpdate}
        />
      )}

      <ImportConfirmModal
        pendingImport={pendingImport}
        courses={courses}
        locale={locale}
        t={t}
        onCancel={onCancelImport}
        onConfirm={onConfirmImport}
      />

      <ResetConfirmModal
        open={showResetModal}
        t={t}
        onCancel={onCancelReset}
        onConfirm={onConfirmReset}
      />
    </>
  );
}
