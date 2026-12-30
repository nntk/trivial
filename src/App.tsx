import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppView,
  CompanionSyncConfig,
  CourseProgressState,
  GitHubSyncConfig,
  Locale
} from './types';
import { getUiText } from './i18n';
import { getCourseIndex } from './utils/courseIndex';
import {
  buildTodaySessionQueue,
  clearAllTodaySessionSnapshots,
  clearTodaySessionSnapshot,
  loadTodaySessionCompleted,
  loadTodaySessionSnapshot,
  markTodaySessionItemDone,
  saveTodaySessionCompleted,
  saveTodaySessionSnapshot,
  summarizeTodaySessionItems
} from './utils/studyCoach';
import { getUnlockedStageIds } from './data/progressionRules';
import type { UnknownCoursesMap } from './utils/progress';
import { getHighestUnlockedStageIndex } from './utils/progress';
import {
  collectUpcomingReviewTimestamps,
  computeCourseMasterySummary,
  getComboMultiplier
} from './utils/mastery';
import { getLoadedCourses } from './data/courses';
import { useCourseProgress } from './hooks/useCourseProgress';
import { useCourseLoaders, useLocaleOverlayLoader } from './hooks/useCourseLoaders';
import { useFeedbackToasts } from './hooks/useFeedbackToasts';
import { useAtelierSession } from './hooks/useAtelierSession';
import { useAiTutorContext } from './hooks/useAiTutorContext';
import { useCompanionSync } from './hooks/useCompanionSync';
import { useGitHubAutoSync } from './hooks/useGitHubAutoSync';
import { usePwaLifecycle, type ExerciseNavSignal } from './hooks/usePwaLifecycle';
import { useAppKeyboardShortcuts } from './hooks/useAppKeyboardShortcuts';
import { useAppActivityHandlers } from './hooks/useAppActivityHandlers';
import { loadCompanionSyncConfig, saveCompanionSyncConfig } from './utils/sync/companionClient';
import { loadGitHubSyncConfig, saveGitHubSyncConfig } from './utils/sync/githubRepoSync';
import {
  parseStartupShortcut,
  syncReminderScheduleToIdb,
  updateAppBadge
} from './utils/pwa';
import { clearCourseTutorThreads } from './utils/aiTutor';
import { useTheme } from './utils/theme';
import { isSfxMuted, playSlotClick, setSfxMuted } from './utils/sfx';
import { TopNavBar } from './components/TopNavBar';
import { AppViewRouter } from './components/shared/AppViewRouter';
import { AppOverlayHost, type PendingImportState } from './components/shared/AppOverlayHost';
import { TrivialAppProvider } from './context/TrivialAppContext';

export function App() {
  const [activeCourseId, setActiveCourseId] = useState<string>(() => {
    const initialCourses = getLoadedCourses();
    try {
      const saved = localStorage.getItem('trivial_active_course');
      if (saved && initialCourses.some((c) => c.courseId === saved)) return saved;
    } catch (_e) {}
    return initialCourses[0].courseId;
  });
  const { courses, setCourses, detailsReady, detailsError, retryDetailsLoad } =
    useCourseLoaders(activeCourseId);

  const course = useMemo(
    () => courses.find((c) => c.courseId === activeCourseId) || courses[0],
    [courses, activeCourseId]
  );
  const courseIndex = useMemo(() => getCourseIndex(course), [course]);
  const cardMap = courseIndex.cardById;
  const recipeByOutput = courseIndex.recipeByOutput;

  const storageWarnCallbackRef = useRef<() => void>(() => {});
  const onStorageError = useCallback(() => {
    storageWarnCallbackRef.current();
  }, []);

  const {
    progressByCourse,
    unknownCourses,
    activeProgress,
    locale,
    localeUpdatedAt,
    setLocale,
    toggleSandboxMode,
    recordDiscovery,
    resetActiveCourse,
    recordBossVictory,
    recordExerciseAttempt,
    recordExamBatch,
    updateLatestExamHistory,
    recordCardRecall,
    recordCounterexampleSolved,
    recordMisconception,
    advanceGuidedTier,
    setFlashcardStage,
    completeVisualChallenge,
    markCounterexampleMissed,
    setSemesterWeek,
    importProgress
  } = useCourseProgress(courses, activeCourseId, course, onStorageError, detailsReady);

  useLocaleOverlayLoader(locale, setCourses, detailsReady);

  const { unlockedIds, defeatedBossIds, solvedExerciseIds, sandboxMode } = activeProgress;
  const startupShortcut = useMemo(
    () => (typeof window !== 'undefined' ? parseStartupShortcut(window.location.search) : {}),
    []
  );

  const [view, setView] = useState<AppView>(startupShortcut.view || 'atelier');
  const [activeBossId, setActiveBossId] = useState<string | null>(null);
  const [exerciseNavSignal, setExerciseNavSignal] = useState<ExerciseNavSignal | null>(
    startupShortcut.exerciseNavSignal || null
  );
  const activeBossIdRef = useRef<string | null>(null);
  activeBossIdRef.current = activeBossId;
  const swConfirmMsgRef = useRef<string>('Leave active battle?');

  const handleNavigateView = useCallback((nextView: AppView) => {
    setView(nextView);
    if (nextView !== 'bosses') setActiveBossId(null);
  }, []);

  const {
    swUpdateReg,
    setSwUpdateReg,
    handleApplySwUpdate,
    canInstallApp,
    handleInstallApp,
    reminderConfig,
    reminderStatus,
    handleUpdateReminderConfig
  } = usePwaLifecycle({
    activeBossIdRef,
    swConfirmMsgRef,
    onNavigateView: handleNavigateView,
    onExerciseNavSignal: setExerciseNavSignal,
    startupShortcut
  });

  const { theme, setTheme } = useTheme();
  const [sfxMuted, setSfxMutedState] = useState<boolean>(() => isSfxMuted());
  const handleToggleSfx = useCallback(() => {
    setSfxMutedState((prev) => {
      const next = !prev;
      setSfxMuted(next);
      if (!next) playSlotClick('B');
      return next;
    });
  }, []);

  const { xpToasts, pushXpToast, synthFx, triggerSynthFx } = useFeedbackToasts();
  const [companionConfig, setCompanionConfig] = useState<CompanionSyncConfig>(() =>
    loadCompanionSyncConfig()
  );
  const [githubConfig, setGitHubConfig] = useState<GitHubSyncConfig>(() =>
    loadGitHubSyncConfig()
  );
  const [guideSeen, setGuideSeen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('trivial_guide_seen') === '1';
    } catch (_e) {
      return false;
    }
  });
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState<boolean>(false);
  const [showSyncModal, setShowSyncModal] = useState<boolean>(false);
  const [atelierSearchOpen, setAtelierSearchOpen] = useState<boolean>(false);
  const [atelierFilterCount, setAtelierFilterCount] = useState<number>(0);
  const [practiceSearchOpen, setPracticeSearchOpen] = useState<boolean>(false);
  const [practiceFilterCount, setPracticeFilterCount] = useState<number>(0);
  const [exerciseSubMode, setExerciseSubMode] = useState<
    'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam'
  >('practice');
  const [showTodaySession, setShowTodaySession] = useState<boolean>(false);
  const [todayPlanRefreshNonce, setTodayPlanRefreshNonce] = useState<number>(0);
  const [todayCompletedByCourse, setTodayCompletedByCourse] = useState<Record<string, string[]>>(
    () =>
      Object.fromEntries(
        courses.map((c) => [c.courseId, loadTodaySessionCompleted(c.courseId)])
      )
  );
  const todayCompletedIds = todayCompletedByCourse[course.courseId] || [];
  const handleMarkTodayItemDone = useCallback(
    (itemId: string) => {
      const next = markTodaySessionItemDone(course.courseId, itemId);
      setTodayCompletedByCourse((prev) => ({ ...prev, [course.courseId]: next }));
    },
    [course.courseId]
  );
  const handleRefreshTodayPlan = useCallback(() => {
    clearTodaySessionSnapshot(course.courseId);
    setTodayCompletedByCourse((prev) => ({ ...prev, [course.courseId]: [] }));
    setTodayPlanRefreshNonce((n) => n + 1);
  }, [course.courseId]);
  const [courseResetEpoch, setCourseResetEpoch] = useState<number>(0);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [pendingImport, setPendingImport] = useState<PendingImportState | null>(null);

  const markGuideSeen = useCallback(() => {
    setGuideSeen(true);
    try {
      localStorage.setItem('trivial_guide_seen', '1');
    } catch (_e) {}
  }, []);

  const t = getUiText(locale);
  swConfirmMsgRef.current = t.leaveBossConfirm || 'Leave active Proof Boss battle?';
  storageWarnCallbackRef.current = () => {
    pushXpToast('⚠', t.storageQuotaWarn);
  };

  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);
  const defeatedSet = useMemo(() => new Set(defeatedBossIds), [defeatedBossIds]);
  const solvedExerciseSet = useMemo(() => new Set(solvedExerciseIds), [solvedExerciseIds]);
  const solvedCounterexampleSet = useMemo(
    () => new Set(activeProgress.solvedCounterexampleKeys || []),
    [activeProgress.solvedCounterexampleKeys]
  );
  const missedCounterexampleSet = useMemo(
    () => new Set(activeProgress.missedCounterexampleKeys || []),
    [activeProgress.missedCounterexampleKeys]
  );
  const completedVisualSet = useMemo(
    () => new Set(activeProgress.completedVisualChallenges || []),
    [activeProgress.completedVisualChallenges]
  );
  const unlockedStageKey = useMemo(
    () => Array.from(getUnlockedStageIds(course, unlockedSet, activeProgress.sandboxMode)).sort().join(','),
    [course, unlockedSet, activeProgress.sandboxMode]
  );
  const { plan: todayPlan, loadedFromSnapshot: todayPlanFromSnapshot } = useMemo(() => {
    void todayPlanRefreshNonce;
    const semWeek = activeProgress.semesterWeek ?? null;
    const savedItems = loadTodaySessionSnapshot(
      course.courseId,
      semWeek,
      activeProgress.sandboxMode,
      unlockedStageKey
    );
    if (savedItems && savedItems.length > 0) {
      return {
        plan: summarizeTodaySessionItems(savedItems, semWeek),
        loadedFromSnapshot: true
      };
    }
    return {
      plan: buildTodaySessionQueue({
        course,
        progress: activeProgress,
        locale,
        semesterWeek: semWeek
      }),
      loadedFromSnapshot: false
    };
  }, [course, activeProgress, locale, unlockedStageKey, todayPlanRefreshNonce]);
  useEffect(() => {
    if (!detailsReady || todayPlanFromSnapshot || todayPlan.items.length === 0) return;
    saveTodaySessionSnapshot(
      course.courseId,
      todayPlan.items,
      activeProgress.semesterWeek ?? null,
      activeProgress.sandboxMode,
      unlockedStageKey
    );
  }, [
    detailsReady,
    todayPlanFromSnapshot,
    todayPlan.items,
    course.courseId,
    activeProgress.semesterWeek,
    activeProgress.sandboxMode,
    unlockedStageKey
  ]);
  const highestUnlockedStageIndex = useMemo(
    () => getHighestUnlockedStageIndex(course, unlockedIds, sandboxMode),
    [course, unlockedIds, sandboxMode]
  );
  const allChaptersCleared = useMemo(
    () =>
      course.chapterStages.every((stage) => stage.theoremIds.every((tid) => unlockedSet.has(tid))),
    [course.chapterStages, unlockedSet]
  );
  const activeStageIndex = useMemo(() => {
    const idx = course.chapterStages.findIndex(
      (stage) => !stage.theoremIds.every((tid) => unlockedSet.has(tid))
    );
    return idx === -1 ? course.chapterStages.length - 1 : idx;
  }, [course.chapterStages, unlockedSet]);
  const totalCollectible = courseIndex.totalCollectible;
  const unlockedCollectible = useMemo(
    () => unlockedIds.filter((id) => cardMap[id] && cardMap[id].category !== 'auxiliary').length,
    [unlockedIds, cardMap]
  );
  const masterySummary = useMemo(
    () => computeCourseMasterySummary(course, activeProgress),
    [course, activeProgress]
  );
  const activeBoss = useMemo(
    () => (activeBossId ? course.bosses.find((b) => b.id === activeBossId) || null : null),
    [activeBossId, course.bosses]
  );

  const atelier = useAtelierSession({
    course,
    courseIndex,
    cardMap,
    unlockedIds,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    allChaptersCleared,
    locale,
    t,
    recordDiscovery,
    toggleSandboxMode,
    triggerSynthFx,
    pushXpToast,
    setView,
    setActiveBossId
  });

  const ai = useAiTutorContext({
    course,
    cardMap,
    activeProgress,
    masterySummary,
    locale,
    view,
    sandboxMode,
    activeStageIndex,
    unlockedIds,
    unlockedSet,
    slotA: atelier.slotA,
    slotB: atelier.slotB,
    activeTargetCard: atelier.activeTargetCard,
    atelierHintTier: atelier.atelierHintTier,
    activeBoss,
    drawerCardId: atelier.drawerState?.cardId ?? null,
    onStorageError
  });

  const { companionStatus, pendingCritiques, acknowledgeCritique } = useCompanionSync({
    config: companionConfig,
    activeCourseId: course.courseId,
    locale,
    view,
    sandboxMode,
    workspaceSnapshot: ai.atelierWorkspaceSnapshot,
    activeTargetCardId: view === 'atelier' ? atelier.activeTargetCard?.id ?? null : null,
    atelierHintTier: view === 'atelier' ? atelier.atelierHintTier : 0,
    activeExerciseId: ai.resolvedExercise?.id ?? null,
    activeCardId: ai.activeAiCard?.id ?? null,
    activeBossId: activeBoss?.id ?? null,
    activeGuidedTier:
      ai.resolvedExercise?.id && activeProgress.guidedTierByExercise
        ? activeProgress.guidedTierByExercise[ai.resolvedExercise.id] ?? null
        : null,
    progressByCourse,
    getLiveProofSnapshot: ai.getLiveProofSnapshot,
    snapshotNonce: ai.liveProofNonce,
    onConfigExternalChange: setCompanionConfig
  });

  const handleApplyAutoMergedProgress = useCallback(
    (
      nextByCourse: Record<string, CourseProgressState>,
      nextLocale: Locale,
      nextLocaleUpdatedAt?: number,
      nextUnknownCourses?: UnknownCoursesMap
    ) => {
      importProgress(nextByCourse, nextLocale, nextLocaleUpdatedAt, nextUnknownCourses);
      let shouldRefreshActivePlan = false;
      for (const c of courses) {
        const prev = progressByCourse[c.courseId];
        const next = nextByCourse[c.courseId];
        if (!next) continue;
        const resetChanged = (prev?.resetAt ?? 0) !== (next.resetAt ?? 0);
        const scopeChanged =
          Boolean(prev?.sandboxMode) !== Boolean(next.sandboxMode) ||
          (prev?.semesterWeek ?? null) !== (next.semesterWeek ?? null);
        if (resetChanged) {
          clearTodaySessionSnapshot(c.courseId);
          setTodayCompletedByCourse((cur) => ({ ...cur, [c.courseId]: [] }));
          if (c.courseId === course.courseId) shouldRefreshActivePlan = true;
        } else if (scopeChanged && c.courseId === course.courseId) {
          shouldRefreshActivePlan = true;
        }
      }
      if (shouldRefreshActivePlan) {
        setTodayPlanRefreshNonce((n) => n + 1);
      }
    },
    [importProgress, courses, progressByCourse, course.courseId]
  );

  const githubSync = useGitHubAutoSync({
    config: githubConfig,
    detailsReady,
    courses,
    progressByCourse,
    unknownCourses,
    locale,
    localeUpdatedAt,
    onConfigExternalChange: setGitHubConfig,
    onApplyMergedProgress: handleApplyAutoMergedProgress
  });

  const prevViewRef = useRef<AppView>(view);
  const prevDrawerCardIdRef = useRef<string | null>(null);
  useEffect(() => {
    const prevView = prevViewRef.current;
    prevViewRef.current = view;
    if (view !== prevView) {
      if (view !== 'exercises') {
        ai.setAiActiveExercise(null);
        ai.clearLiveProof();
      }
      ai.setAiActiveCard(null);
      setAtelierSearchOpen(false);
      setPracticeSearchOpen(false);
    }
    if (view === 'bosses' && activeBossId) {
      ai.setAiActiveExercise(null);
      ai.setAiActiveCard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, activeBossId]);

  useEffect(() => {
    if (view === 'exercises' && exerciseSubMode !== 'practice') {
      ai.clearLiveProof();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, exerciseSubMode]);

  useEffect(() => {
    const curCardId = atelier.drawerState?.cardId ?? null;
    const prevCardId = prevDrawerCardIdRef.current;
    prevDrawerCardIdRef.current = curCardId;
    if (prevCardId && !curCardId && (view === 'exercises' || view === 'bosses')) {
      ai.setAiActiveCard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atelier.drawerState, view]);

  useEffect(() => {
    atelier.resetAtelierTransientState(true);
    setShowTodaySession(false);
    setActiveBossId(null);
    setExerciseNavSignal(null);
    ai.resetAiTransientContext();
    try {
      localStorage.setItem('trivial_active_course', course.courseId);
    } catch (_e) {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.courseId]);

  useEffect(() => {
    if (!detailsReady) return;
    const { dueNow, upcomingTimestamps } = collectUpcomingReviewTimestamps(courses, progressByCourse);
    updateAppBadge(dueNow);
    const tid = window.setTimeout(() => {
      syncReminderScheduleToIdb({
        upcomingTimestamps,
        reminderEnabled: reminderConfig.enabled,
        reminderHour: reminderConfig.hour,
        locale,
        notifTitle: t.studyReminderNotifTitle,
        notifBodyTemplate: t.studyReminderNotifBody
      });
    }, 750);
    return () => window.clearTimeout(tid);
  }, [detailsReady, courses, progressByCourse, reminderConfig, locale, t.studyReminderNotifTitle, t.studyReminderNotifBody]);

  useAppKeyboardShortcuts({
    view,
    showGuideModal,
    setShowGuideModal,
    showResetModal,
    setShowResetModal,
    showSettingsMenu,
    setShowSettingsMenu,
    atelierSearchOpen,
    setAtelierSearchOpen,
    practiceSearchOpen,
    setPracticeSearchOpen,
    aiDrawerOpen: ai.aiDrawerOpen,
    aiDocked: Boolean(ai.aiConfig.docked),
    setAiDrawerOpen: ai.setAiDrawerOpen,
    hasDrawerState: Boolean(atelier.drawerState),
    hasPendingJustification: Boolean(atelier.pendingJustification),
    tourActive,
    showTodaySession,
    showSyncModal,
    pendingImport,
    slotA: atelier.slotA,
    slotB: atelier.slotB,
    onClearSlots: () => {
      atelier.setSlotA(null);
      atelier.setSlotB(null);
    },
    onHint: atelier.handleHint
  });

  const handleConfirmReset = () => {
    clearCourseTutorThreads(course.courseId);
    resetActiveCourse();
    clearTodaySessionSnapshot(course.courseId);
    saveTodaySessionCompleted(course.courseId, []);
    setTodayCompletedByCourse((prev) => ({ ...prev, [course.courseId]: [] }));
    atelier.resetAtelierTransientState(false);
    setCourseResetEpoch((n) => n + 1);
    setActiveBossId(null);
    setShowResetModal(false);
  };

  const {
    handleBossVictory,
    handleRecordExerciseAttempt: rawHandleRecordExerciseAttempt,
    handleCompleteVisualChallenge,
    handleRecordExamBatch,
    handleRecordCardRecall: rawHandleRecordCardRecall,
    handleSolveCounterexample: rawHandleSolveCounterexample,
    handleExportProgress,
    handleImportProgressFile
  } = useAppActivityHandlers({
    courses,
    progressByCourse,
    unknownCourses,
    locale,
    localeUpdatedAt,
    t,
    recordBossVictory,
    recordExerciseAttempt,
    recordMisconception,
    completeVisualChallenge,
    recordExamBatch,
    recordCardRecall,
    recordCounterexampleSolved,
    pushXpToast,
    setShowSettingsMenu,
    setPendingImport
  });

  const handleRecordExerciseAttempt = useCallback(
    (payload: Parameters<typeof rawHandleRecordExerciseAttempt>[0]) => {
      const xp = rawHandleRecordExerciseAttempt(payload);
      if (payload.correct) handleMarkTodayItemDone(`ex:${payload.exercise.id}`);
      return xp;
    },
    [rawHandleRecordExerciseAttempt, handleMarkTodayItemDone]
  );

  const handleRecordCardRecall = useCallback(
    (cardId: string, rating: Parameters<typeof rawHandleRecordCardRecall>[1]) => {
      rawHandleRecordCardRecall(cardId, rating);
      if (rating !== 'again') handleMarkTodayItemDone(`fc:${cardId}`);
    },
    [rawHandleRecordCardRecall, handleMarkTodayItemDone]
  );

  const handleSolveCounterexample = useCallback(
    (key: string, xp: number, label: string) => {
      rawHandleSolveCounterexample(key, xp, label);
      handleMarkTodayItemDone(`ce:${key}`);
    },
    [rawHandleSolveCounterexample, handleMarkTodayItemDone]
  );

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    importProgress(
      pendingImport.progressByCourse,
      pendingImport.locale,
      pendingImport.localeUpdatedAt,
      pendingImport.unknownCourses
    );
    if (pendingImport.githubSha) {
      githubSync.recordManualPullConfirmed(
        pendingImport.githubSha,
        pendingImport.githubEtag,
        pendingImport.progressByCourse,
        pendingImport.locale,
        pendingImport.unknownCourses
      );
    }
    setPendingImport(null);
    clearAllTodaySessionSnapshots();
    setTodayCompletedByCourse(Object.fromEntries(courses.map((c) => [c.courseId, []])));
    setTodayPlanRefreshNonce((n) => n + 1);
    pushXpToast(t.importDoneToast);
  };

  const progressPct = Math.round((unlockedCollectible / Math.max(1, totalCollectible)) * 100);
  const comboMultiplier = getComboMultiplier(activeProgress.comboStreak);
  const isAiDockedOpen = ai.aiDrawerOpen && Boolean(ai.aiConfig.docked);
  const showHeaderSearch = view === 'atelier' || (view === 'exercises' && exerciseSubMode === 'practice');
  const inspectCard = (cardId: string) =>
    atelier.setDrawerState({ cardId, recipe: recipeByOutput[cardId] || null, isNew: false });

  const appContextValue = useMemo(
    () => ({
      view,
      course,
      cardMap,
      recipeByOutput,
      activeProgress,
      completedVisualSet,
      locale,
      t,
      aiConfig: ai.aiConfig,
      aiContext: ai.aiContext
    }),
    [
      view,
      course,
      cardMap,
      recipeByOutput,
      activeProgress,
      completedVisualSet,
      locale,
      t,
      ai.aiConfig,
      ai.aiContext
    ]
  );

  return (
    <div
      className={`min-h-[100dvh] pb-[env(safe-area-inset-bottom)] flex flex-col text-ink transition-[padding] duration-200 ${
        isAiDockedOpen ? 'lg:pr-[420px]' : ''
      }`}
    >
      <TopNavBar
        courses={courses}
        course={course}
        view={view}
        locale={locale}
        t={t}
        craftableNowCount={atelier.craftableNowCount}
        dueCount={masterySummary.dueCount}
        swissGrade={masterySummary.swissGrade}
        unlockedCollectible={unlockedCollectible}
        totalCollectible={totalCollectible}
        progressPct={progressPct}
        xp={activeProgress.xp}
        comboMultiplier={comboMultiplier}
        aiConfig={ai.aiConfig}
        sfxMuted={sfxMuted}
        theme={theme}
        sandboxMode={sandboxMode}
        showSearchToggle={showHeaderSearch}
        searchOpen={view === 'atelier' ? atelierSearchOpen : practiceSearchOpen}
        searchActiveCount={view === 'atelier' ? atelierFilterCount : practiceFilterCount}
        showSettingsMenu={showSettingsMenu}
        onSelectCourse={(nextCourseId) => {
          setActiveCourseId(nextCourseId);
          setAtelierSearchOpen(false);
          setPracticeSearchOpen(false);
        }}
        onSelectView={(nextView) => {
          setView(nextView);
          setAtelierSearchOpen(false);
          setPracticeSearchOpen(false);
          if (nextView !== view) {
            ai.setAiActiveExercise(null);
            ai.setAiActiveCard(null);
          }
          if (nextView !== 'bosses') setActiveBossId(null);
        }}
        onToggleSandboxMode={atelier.handleToggleSandboxMode}
        onToggleSearch={() => {
          if (view === 'atelier') setAtelierSearchOpen((o) => !o);
          else if (view === 'exercises') setPracticeSearchOpen((o) => !o);
        }}
        onHint={atelier.handleHint}
        onOpenAiTutor={() => ai.setAiDrawerOpen(true)}
        onOpenGuide={() => setShowGuideModal(true)}
        onStartTour={() => setTourActive(true)}
        onToggleSfx={handleToggleSfx}
        onSetTheme={setTheme}
        onToggleSettingsMenu={() => setShowSettingsMenu((s) => !s)}
        onCloseSettingsMenu={() => setShowSettingsMenu(false)}
        onSetLocale={setLocale}
        onExportProgress={handleExportProgress}
        onImportProgressFile={handleImportProgressFile}
        onOpenSyncModal={() => setShowSyncModal(true)}
        syncActive={Boolean(
          companionStatus === 'connected' ||
            githubSync.status === 'synced' ||
            (githubConfig.owner && githubConfig.repo && githubConfig.token)
        )}
        syncIndicator={
          githubSync.status === 'error'
            ? 'error'
            : githubSync.status === 'token_required' || githubSync.status === 'offline_queued'
            ? 'warning'
            : companionStatus === 'connected' ||
              githubSync.status === 'synced' ||
              githubSync.status === 'pulling' ||
              githubSync.status === 'pushing'
            ? 'active'
            : 'off'
        }
        onRequestReset={() => setShowResetModal(true)}
        canInstallApp={canInstallApp}
        onInstallApp={() => {
          void handleInstallApp();
        }}
        reminderConfig={reminderConfig}
        reminderStatus={reminderStatus}
        onUpdateReminderConfig={(next) => {
          void handleUpdateReminderConfig(next);
        }}
      />

      <TrivialAppProvider value={appContextValue}>
        <AppViewRouter
          unlockedSet={unlockedSet}
          defeatedSet={defeatedSet}
          solvedExerciseSet={solvedExerciseSet}
          solvedCounterexampleSet={solvedCounterexampleSet}
          missedCounterexampleSet={missedCounterexampleSet}
          unlockedCollectible={unlockedCollectible}
          totalCollectible={totalCollectible}
          sandboxMode={sandboxMode}
          highestUnlockedStageIndex={highestUnlockedStageIndex}
          activeStageIndex={activeStageIndex}
          allChaptersCleared={allChaptersCleared}
          detailsReady={detailsReady}
          detailsError={detailsError}
          retryDetailsLoad={retryDetailsLoad}
          activeBoss={activeBoss}
        setActiveBossId={setActiveBossId}
        setView={setView}
        setExerciseNavSignal={setExerciseNavSignal}
        exerciseNavSignal={exerciseNavSignal}
        atelierSearchOpen={atelierSearchOpen}
        setAtelierSearchOpen={setAtelierSearchOpen}
        setAtelierFilterCount={setAtelierFilterCount}
        practiceSearchOpen={practiceSearchOpen}
        setPracticeSearchOpen={setPracticeSearchOpen}
        setPracticeFilterCount={setPracticeFilterCount}
        setExerciseSubMode={setExerciseSubMode}
        courseResetEpoch={courseResetEpoch}
        guideSeen={guideSeen}
        onOpenSettings={() => {
          setAtelierSearchOpen(false);
          setShowSettingsMenu(true);
        }}
        onOpenGuide={() => setShowGuideModal(true)}
        onStartTour={() => setTourActive(true)}
        onDismissWelcome={markGuideSeen}
        todayPlan={todayPlan}
        onStartTodaySession={() => setShowTodaySession(true)}
        slotA={atelier.slotA}
        slotB={atelier.slotB}
        synthFx={synthFx}
        banner={atelier.banner}
        hintCardId={atelier.hintCardId}
        recentlyUnlockedIds={atelier.recentlyUnlockedIds}
        resetFiltersNonce={atelier.resetFiltersNonce}
        targetRecipe={atelier.activeTargetRecipe}
        targetCard={atelier.activeTargetCard}
        targetIndex={atelier.clampedTargetIdx}
        totalTargets={atelier.activeStageTargets.length}
        atelierHintTier={atelier.atelierHintTier}
        atelierHintText={atelier.atelierHintText}
        onPlaceInSlot={atelier.handlePlaceInSlot}
        onClearSlotA={() => atelier.setSlotA(null)}
        onClearSlotB={() => atelier.setSlotB(null)}
        onClearBothSlots={() => {
          atelier.setSlotA(null);
          atelier.setSlotB(null);
        }}
        onPrevTarget={atelier.handlePrevTarget}
        onNextTarget={atelier.handleNextTarget}
        onAdvanceAtelierHint={atelier.handleAdvanceAtelierHint}
        onDismissBanner={() => atelier.setBanner({ kind: 'idle' })}
        onInspectCardDrawer={atelier.setDrawerState}
        onInspectCard={inspectCard}
        onLoadFromConstellation={atelier.handleLoadFromConstellation}
        stagedCritiques={pendingCritiques}
        onAcknowledgeCritique={(id) => void acknowledgeCritique(id)}
        onDraftSnapshotChange={ai.handleDraftSnapshotChange}
        onAskAiExercise={(exercise, prompt, handoff) => {
          ai.setAiActiveCard(null);
          ai.setAiActiveExercise(exercise);
          if (handoff) ai.setAiPendingHandoff({ ...handoff, exercise, prompt, nonce: Date.now() });
          else if (prompt) ai.setAiPendingPrompt(prompt);
          ai.setAiDrawerOpen(true);
        }}
        onAskAiCard={(card, prompt) => {
          ai.setAiActiveExercise(null);
          ai.setAiActiveCard(card);
          if (prompt) ai.setAiPendingPrompt(prompt);
          ai.setAiDrawerOpen(true);
        }}
        onAskAiBoss={(prompt) => {
          ai.setAiActiveExercise(null);
          ai.setAiActiveCard(null);
          if (prompt) ai.setAiPendingPrompt(prompt);
          ai.setAiDrawerOpen(true);
        }}
        onOpenAiTutor={(prompt) => {
          ai.setAiActiveExercise(null);
          ai.setAiActiveCard(null);
          if (prompt) ai.setAiPendingPrompt(prompt);
          ai.setAiDrawerOpen(true);
        }}
        onBossVictory={handleBossVictory}
        onRecordAttempt={handleRecordExerciseAttempt}
        onRecordExamBatch={handleRecordExamBatch}
        onUpdateLatestExamHistory={updateLatestExamHistory}
        onRecordCardRecall={handleRecordCardRecall}
        onUpdateCardStage={setFlashcardStage}
        onGuidedTierChange={advanceGuidedTier}
        onRecordMisconception={recordMisconception}
        onMissCounterexample={(key, tag, sourceId) => markCounterexampleMissed(key, tag, sourceId)}
        onCompleteVisualChallenge={handleCompleteVisualChallenge}
        onSolveCounterexample={handleSolveCounterexample}
        onSetSemesterWeek={setSemesterWeek}
      />

      <AppOverlayHost
        courses={courses}
        progressByCourse={progressByCourse}
        unknownCourses={unknownCourses}
        localeUpdatedAt={localeUpdatedAt}
        downstreamCardsForDrawer={atelier.downstreamCardsForDrawer}
        todayPlan={todayPlan}
        todayCompletedIds={todayCompletedIds}
        onMarkTodayItemCompleted={handleMarkTodayItemDone}
        onRefreshTodayPlan={handleRefreshTodayPlan}
        drawerState={atelier.drawerState}
        setDrawerState={atelier.setDrawerState}
        pendingJustification={atelier.pendingJustification}
        onPassJustification={(payload) => {
          atelier.setPendingJustification(null);
          atelier.finalizeNewDiscovery(payload);
        }}
        onWrongJustification={(tag, recipeId) => {
          if (tag) recordMisconception(tag, recipeId);
        }}
        onCancelJustification={() => atelier.setPendingJustification(null)}
        showTodaySession={showTodaySession}
        onCloseTodaySession={() => setShowTodaySession(false)}
        aiDrawerOpen={ai.aiDrawerOpen}
        aiPendingPrompt={ai.aiPendingPrompt}
        aiPendingHandoff={ai.aiPendingHandoff}
        onCloseAiDrawer={() => ai.setAiDrawerOpen(false)}
        onUpdateAiConfig={ai.handleUpdateAiConfig}
        onConsumeAiPrompt={() => ai.setAiPendingPrompt(null)}
        onConsumeAiHandoff={() => ai.setAiPendingHandoff(null)}
        onAskAiCard={(card) => {
          ai.setAiActiveExercise(null);
          ai.setAiActiveCard(card);
          ai.setAiDrawerOpen(true);
        }}
        showSyncModal={showSyncModal}
        onOpenSyncModal={() => setShowSyncModal(true)}
        onCloseSyncModal={() => setShowSyncModal(false)}
        companionConfig={companionConfig}
        companionStatus={companionStatus}
        onUpdateCompanionConfig={(next) => {
          setCompanionConfig(next);
          saveCompanionSyncConfig(next);
        }}
        githubConfig={githubConfig}
        githubSyncStatus={githubSync.status}
        githubLastSyncedAt={githubSync.lastSyncedAt}
        githubLastError={githubSync.lastError}
        githubPendingDirty={githubSync.pendingDirty}
        onUpdateGitHubConfig={(next) => {
          setGitHubConfig(next);
          saveGitHubSyncConfig(next);
        }}
        onGitHubSyncNow={githubSync.syncNow}
        onGitHubManualPush={githubSync.manualPush}
        onGitHubManualPull={githubSync.manualPullPreview}
        onApplyRemoteProgress={(nextProgress, nextLocale, meta) => {
          setPendingImport({
            progressByCourse: nextProgress,
            unknownCourses: meta?.unknownCourses,
            locale: nextLocale,
            localeUpdatedAt: meta?.localeUpdatedAt,
            exportedAt: meta?.exportedAt,
            githubSha: meta?.sha,
            githubEtag: meta?.etag
          });
        }}
        xpToasts={xpToasts}
        showGuideModal={showGuideModal}
        onCloseGuideModal={() => {
          setShowGuideModal(false);
          markGuideSeen();
        }}
        onStartTourFromGuide={() => {
          setShowGuideModal(false);
          setTourActive(true);
        }}
        tourActive={tourActive}
        onFinishTour={() => {
          setTourActive(false);
          markGuideSeen();
        }}
        onNavigateView={handleNavigateView}
        onExerciseNavSignal={setExerciseNavSignal}
        onCompleteVisualChallenge={handleCompleteVisualChallenge}
        swUpdateReg={swUpdateReg}
        onApplySwUpdate={handleApplySwUpdate}
        onDismissSwUpdate={() => setSwUpdateReg(null)}
        pendingImport={pendingImport}
        onCancelImport={() => setPendingImport(null)}
        onConfirmImport={handleConfirmImport}
        showResetModal={showResetModal}
        onCancelReset={() => setShowResetModal(false)}
        onConfirmReset={handleConfirmReset}
      />
      </TrivialAppProvider>
    </div>
  );
}
