import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  AppView,
  ChapterStage,
  CompanionSyncConfig,
  CourseProgressState,
  GitHubSyncConfig,
  Locale,
  MathCard,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence,
  SynthesisRecipe
} from './types';
import { ensureUiLocaleLoaded, getUiText } from './i18n';
import {
  areCourseDetailsLoaded,
  ensureCourseDetailsLoaded,
  ensureCurriculumLocaleLoaded,
  getLoadedCourses
} from './data/courses';
import { getCardText, getLocalizedText } from './utils/helpers';
import { getCourseIndex } from './utils/courseIndex';
import {
  computeDirectionalNearHint,
  evaluateSynthesisPair,
  getCraftableUndiscoveredRecipes,
  pickHintDecision,
  pickSocraticAtelierHint
} from './utils/synthesis';
import { buildTodaySessionQueue } from './utils/studyCoach';
import {
  exportAllProgressJson,
  getHighestUnlockedStageIndex,
  parseImportedProgressJson
} from './utils/progress';
import {
  collectUpcomingReviewTimestamps,
  computeCourseMasterySummary,
  getComboMultiplier,
  getTodayKey
} from './utils/mastery';
import { useCourseProgress } from './hooks/useCourseProgress';
import { useCompanionSync } from './hooks/useCompanionSync';
import { useGitHubAutoSync } from './hooks/useGitHubAutoSync';
import { usePwaLifecycle, type ExerciseNavSignal } from './hooks/usePwaLifecycle';
import {
  loadCompanionSyncConfig,
  saveCompanionSyncConfig
} from './utils/sync/companionClient';
import {
  loadGitHubSyncConfig,
  saveGitHubSyncConfig
} from './utils/sync/githubRepoSync';
import {
  parseStartupShortcut,
  shareOrDownloadJson,
  syncReminderScheduleToIdb,
  updateAppBadge
} from './utils/pwa';
import {
  AI_CONFIG_STORAGE_KEY,
  clearCourseTutorThreads,
  computePrerequisiteDiagnostics,
  loadAiTutorConfig,
  saveAiTutorConfig
} from './utils/aiTutor';
import { useTheme } from './utils/theme';
import {
  isSfxMuted,
  playChapterClear,
  playDiscovery,
  playExerciseResult,
  playFizzle,
  playPhaseAdvance,
  playSlotClick,
  setSfxMuted
} from './utils/sfx';
import { burstChapterClear, burstDiscovery, burstMasteryUp } from './utils/celebrate';
import { TopNavBar } from './components/TopNavBar';
import { AtelierView, type SynthesisBanner } from './components/AtelierView';
import type { ExerciseAttemptPayload } from './components/ExerciseLab';
import { DiscoveryDrawer } from './components/DiscoveryDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  ImportConfirmModal,
  ResetConfirmModal,
  SwUpdateBanner,
  XpToastStack
} from './components/shared/AppModals';

const BossRoster = lazy(() =>
  import('./components/BossRoster').then((m) => ({ default: m.BossRoster }))
);
const BossArena = lazy(() =>
  import('./components/BossArena').then((m) => ({ default: m.BossArena }))
);
const ExerciseLab = lazy(() =>
  import('./components/ExerciseLab').then((m) => ({ default: m.ExerciseLab }))
);
const MasteryDashboard = lazy(() =>
  import('./components/MasteryDashboard').then((m) => ({ default: m.MasteryDashboard }))
);
const JustificationGateModal = lazy(() =>
  import('./components/atelier/JustificationGateModal').then((m) => ({
    default: m.JustificationGateModal
  }))
);
const TodaySessionRunner = lazy(() =>
  import('./components/coach/TodaySessionRunner').then((m) => ({ default: m.TodaySessionRunner }))
);
const SyncSettingsModal = lazy(() =>
  import('./components/shared/SyncSettingsModal').then((m) => ({ default: m.SyncSettingsModal }))
);
const TheoremGraph = lazy(() =>
  import('./components/TheoremGraph').then((m) => ({ default: m.TheoremGraph }))
);
const AiTutorDrawer = lazy(() =>
  import('./components/AiTutorDrawer').then((m) => ({ default: m.AiTutorDrawer }))
);
const OnboardingGuideModal = lazy(() =>
  import('./components/OnboardingGuideModal').then((m) => ({ default: m.OnboardingGuideModal }))
);
const UiTourOverlay = lazy(() =>
  import('./components/UiTourOverlay').then((m) => ({ default: m.UiTourOverlay }))
);

function ViewLoadingFallback({
  error,
  retryLabel,
  onRetry
}: {
  error?: string | null;
  retryLabel?: string;
  onRetry?: () => void;
} = {}) {
  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16 px-4 text-center">
        <p className="text-xs font-mono text-danger max-w-md break-words">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-1.5 rounded-lg bg-surface hover:bg-elevated border border-line text-xs font-semibold text-ink transition"
          >
            {retryLabel || 'Retry'}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex-1 flex items-center justify-center py-16 text-xs text-ink-muted">
      <div className="w-5 h-5 rounded-full border-2 border-line border-t-brand animate-spin" />
    </div>
  );
}

export function App() {
  const [courses, setCourses] = useState(() => getLoadedCourses());
  const [detailsReady, setDetailsReady] = useState(() => areCourseDetailsLoaded());
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsRetryNonce, setDetailsRetryNonce] = useState<number>(0);
  const [, setUiLocaleVersion] = useState(0);
  const [activeCourseId, setActiveCourseId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('trivial_active_course');
      if (saved && courses.some((c) => c.courseId === saved)) return saved;
    } catch (_e) {}
    return courses[0].courseId;
  });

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
    activeProgress,
    locale,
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
  } = useCourseProgress(courses, activeCourseId, course, onStorageError);

  // Load lazy exercise & counterexample chunks right after first paint (or on retry)
  useEffect(() => {
    if (detailsReady) return;
    let cancelled = false;
    setDetailsError(null);
    const kickOff = () => {
      void ensureCourseDetailsLoaded()
        .then((nextCourses) => {
          if (!cancelled) {
            setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
            setDetailsReady(true);
            setDetailsError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setDetailsError(
              err instanceof Error ? err.message : 'Failed to load course details chunk.'
            );
          }
        });
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (detailsRetryNonce === 0 && typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(kickOff, { timeout: 1200 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const tid = window.setTimeout(kickOff, detailsRetryNonce === 0 ? 120 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
  }, [detailsReady, detailsRetryNonce]);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      ensureUiLocaleLoaded(locale),
      ensureCurriculumLocaleLoaded(locale)
    ]).then(([uiRes, currRes]) => {
      if (cancelled) return;
      if (uiRes.status === 'fulfilled') {
        if (typeof document !== 'undefined') {
          document.documentElement.lang = locale;
        }
        setUiLocaleVersion((v) => v + 1);
      }
      if (currRes.status === 'fulfilled') {
        const nextCourses = currRes.value;
        setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const { unlockedIds, defeatedBossIds, solvedExerciseIds, sandboxMode } = activeProgress;

  const startupShortcut = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseStartupShortcut(window.location.search)
        : {},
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

  const handleNavigateFromSw = useCallback((nextView: AppView) => {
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
    onNavigateView: handleNavigateFromSw,
    onExerciseNavSignal: setExerciseNavSignal,
    startupShortcut
  });

  // Sound toggle (enabled by default) & Dark/Light theme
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

  // AI Tutor state
  const [aiConfig, setAiConfig] = useState<AiTutorConfig>(() => loadAiTutorConfig());
  const [companionConfig, setCompanionConfig] = useState<CompanionSyncConfig>(() =>
    loadCompanionSyncConfig()
  );
  const [githubConfig, setGitHubConfig] = useState<GitHubSyncConfig>(() =>
    loadGitHubSyncConfig()
  );
  const liveProofRef = useRef<{ exerciseId: string | null; draftText: string; imageDataUrl: string | null }>({
    exerciseId: null,
    draftText: '',
    imageDataUrl: null
  });
  const [liveProofNonce, setLiveProofNonce] = useState<number>(0);
  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [aiActiveExercise, setAiActiveExercise] = useState<PracticeExercise | null>(null);
  const [aiActiveCard, setAiActiveCard] = useState<MathCard | null>(null);
  const [aiPendingPrompt, setAiPendingPrompt] = useState<string | null>(null);
  const [aiPendingHandoff, setAiPendingHandoff] = useState<AiTutorHandoffPayload | null>(null);

  // UI overlays & Atelier session state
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

  const markGuideSeen = useCallback(() => {
    setGuideSeen(true);
    try {
      localStorage.setItem('trivial_guide_seen', '1');
    } catch (_e) {}
  }, []);

  // '?' opens or closes the Study Guide modal when not typing or inside another dialog
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === '?' && !isTyping) {
        if (document.querySelector('[role="dialog"]') && !showGuideModal) return;
        e.preventDefault();
        setShowGuideModal((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuideModal]);
  const [xpToasts, setXpToasts] = useState<Array<{ text: string; sub?: string; key: number }>>([]);
  const [synthFx, setSynthFx] = useState<'idle' | 'success' | 'fizzle'>('idle');
  const [recentlyUnlockedIds, setRecentlyUnlockedIds] = useState<string[]>([]);
  const [slotA, setSlotA] = useState<string | null>(null);
  const [slotB, setSlotB] = useState<string | null>(null);
  const [banner, setBanner] = useState<SynthesisBanner>({ kind: 'idle' });
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const [targetRecipeIdx, setTargetRecipeIdx] = useState<number>(0);
  const [atelierHintTier, setAtelierHintTier] = useState<0 | 1 | 2 | 3>(0);
  const [showTodaySession, setShowTodaySession] = useState<boolean>(false);
  const [pendingJustification, setPendingJustification] = useState<{
    cardId: string;
    recipe: SynthesisRecipe;
    unlockedStage: ChapterStage | null;
    allStagesCleared: boolean;
  } | null>(null);
  const [resetFiltersNonce, setResetFiltersNonce] = useState<number>(0);
  const [courseResetEpoch, setCourseResetEpoch] = useState<number>(0);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [pendingImport, setPendingImport] = useState<{
    progressByCourse: Record<string, CourseProgressState>;
    locale?: Locale;
    exportedAt?: string;
    githubSha?: string;
    githubEtag?: string;
  } | null>(null);
  const [drawerState, setDrawerState] = useState<{
    cardId: string;
    recipe: SynthesisRecipe | null;
    isNew: boolean;
    unlockedStage?: ChapterStage | null;
    allStagesCleared?: boolean;
  } | null>(null);

  const prevViewRef = useRef<AppView>(view);
  const prevDrawerCardIdRef = useRef<string | null>(null);

  // Deterministic cross-view / Boss / DiscoveryDrawer active-context cleanup
  useEffect(() => {
    const prevView = prevViewRef.current;
    prevViewRef.current = view;
    if (view !== prevView) {
      if (view !== 'exercises') {
        setAiActiveExercise(null);
        if (liveProofRef.current.exerciseId !== null) {
          liveProofRef.current = { exerciseId: null, draftText: '', imageDataUrl: null };
          setLiveProofNonce((n) => n + 1);
        }
      }
      setAiActiveCard(null);
      setAtelierSearchOpen(false);
      setPracticeSearchOpen(false);
    }
    if (view === 'bosses' && activeBossId) {
      setAiActiveExercise(null);
      setAiActiveCard(null);
    }
  }, [view, activeBossId]);

  useEffect(() => {
    const curCardId = drawerState?.cardId ?? null;
    const prevCardId = prevDrawerCardIdRef.current;
    prevDrawerCardIdRef.current = curCardId;
    if (prevCardId && !curCardId && (view === 'exercises' || view === 'bosses')) {
      setAiActiveCard(null);
    }
  }, [drawerState, view]);

  const toastTimersRef = useRef<Set<number>>(new Set());
  const synthFxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      if (synthFxTimerRef.current !== null) {
        window.clearTimeout(synthFxTimerRef.current);
      }
    };
  }, []);

  const pushXpToast = useCallback((text: string, sub?: string) => {
    const key = Date.now() + Math.random();
    setXpToasts((prev) => [...prev.slice(-2), { text, sub, key }]);
    const tid = window.setTimeout(() => {
      toastTimersRef.current.delete(tid);
      setXpToasts((cur) => cur.filter((item) => item.key !== key));
    }, 2800);
    toastTimersRef.current.add(tid);
  }, []);

  const triggerSynthFx = useCallback((kind: 'success' | 'fizzle') => {
    if (synthFxTimerRef.current !== null) {
      window.clearTimeout(synthFxTimerRef.current);
    }
    setSynthFx(kind);
    synthFxTimerRef.current = window.setTimeout(() => {
      synthFxTimerRef.current = null;
      setSynthFx((cur) => (cur === kind ? 'idle' : cur));
    }, 480);
  }, []);

  const handleUpdateAiConfig = useCallback((next: AiTutorConfig) => {
    setAiConfig(next);
    if (!saveAiTutorConfig(next)) {
      storageWarnCallbackRef.current();
    }
  }, []);

  // Multi-tab sync for AI Tutor settings
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === AI_CONFIG_STORAGE_KEY || e.key === null) {
        setAiConfig(loadAiTutorConfig());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Reset transient UI state when switching courses
  useEffect(() => {
    setSlotA(null);
    setSlotB(null);
    setBanner({ kind: 'idle' });
    setHintCardId(null);
    setTargetRecipeIdx(0);
    setAtelierHintTier(0);
    setPendingJustification(null);
    setShowTodaySession(false);
    setActiveBossId(null);
    setDrawerState(null);
    setAiActiveExercise(null);
    setAiActiveCard(null);
    setAiPendingPrompt(null);
    setAiPendingHandoff(null);
    setRecentlyUnlockedIds([]);
    liveProofRef.current = { exerciseId: null, draftText: '', imageDataUrl: null };
    setLiveProofNonce((n) => n + 1);
    try {
      localStorage.setItem('trivial_active_course', course.courseId);
    } catch (_e) {}
  }, [course.courseId]);

  const masterySummary = useMemo(
    () => computeCourseMasterySummary(course, activeProgress),
    [course, activeProgress]
  );

  const t = getUiText(locale);
  swConfirmMsgRef.current = t.leaveBossConfirm || 'Leave active Proof Boss battle?';

  storageWarnCallbackRef.current = () => {
    pushXpToast('⚠', t.storageQuotaWarn);
  };

  // Keep PWA home-screen App Badge and IndexedDB SRS schedule synced once details are ready
  useEffect(() => {
    if (!detailsReady) return;
    const { dueNow, upcomingTimestamps } = collectUpcomingReviewTimestamps(
      courses,
      progressByCourse
    );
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
  }, [
    detailsReady,
    courses,
    progressByCourse,
    reminderConfig,
    locale,
    t.studyReminderNotifTitle,
    t.studyReminderNotifBody
  ]);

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
  const todayPlan = useMemo(
    () =>
      buildTodaySessionQueue({
        course,
        progress: activeProgress,
        locale,
        semesterWeek: activeProgress.semesterWeek ?? null
      }),
    [course, activeProgress, locale]
  );

  const highestUnlockedStageIndex = useMemo(
    () => getHighestUnlockedStageIndex(course, unlockedIds, sandboxMode),
    [course, unlockedIds, sandboxMode]
  );

  const allChaptersCleared = useMemo(
    () =>
      course.chapterStages.every((stage) =>
        stage.theoremIds.every((tid) => unlockedSet.has(tid))
      ),
    [course.chapterStages, unlockedSet]
  );

  const activeStageIndex = useMemo(() => {
    const firstIncomplete = course.chapterStages.findIndex(
      (stage) => !stage.theoremIds.every((tid) => unlockedSet.has(tid))
    );
    return firstIncomplete === -1 ? course.chapterStages.length - 1 : firstIncomplete;
  }, [course.chapterStages, unlockedSet]);

  const totalCollectible = courseIndex.totalCollectible;
  const unlockedCollectible = useMemo(
    () => unlockedIds.filter((id) => cardMap[id] && cardMap[id].category !== 'auxiliary').length,
    [unlockedIds, cardMap]
  );

  const craftableRecipes = useMemo(
    () =>
      getCraftableUndiscoveredRecipes({
        course,
        unlockedSet,
        sandboxMode,
        highestUnlockedStageIndex
      }),
    [course, unlockedSet, sandboxMode, highestUnlockedStageIndex]
  );

  const craftableNowCount = useMemo(
    () => new Set(craftableRecipes.map((r) => r.outputCardId)).size,
    [craftableRecipes]
  );

  const activeStageTargets = useMemo(() => {
    if (sandboxMode) return craftableRecipes;
    const inStage = craftableRecipes.filter(
      (r) => (courseIndex.stageIndexByCardId[r.outputCardId] ?? 0) === activeStageIndex
    );
    return inStage.length > 0 ? inStage : craftableRecipes;
  }, [craftableRecipes, courseIndex.stageIndexByCardId, activeStageIndex, sandboxMode]);

  const clampedTargetIdx =
    activeStageTargets.length > 0 ? targetRecipeIdx % activeStageTargets.length : 0;
  const activeTargetRecipe = activeStageTargets[clampedTargetIdx] ?? null;
  const activeTargetCard = activeTargetRecipe ? cardMap[activeTargetRecipe.outputCardId] ?? null : null;

  const atelierHintText = useMemo(() => {
    if (!activeTargetRecipe || !activeTargetCard || atelierHintTier === 0) return null;
    if (atelierHintTier === 1) {
      if (activeTargetRecipe.socraticHint) {
        return getLocalizedText(activeTargetRecipe.socraticHint, locale);
      }
      return getCardText(activeTargetCard, locale).intuition;
    }
    const decision = pickSocraticAtelierHint({
      targetRecipe: activeTargetRecipe,
      tier: atelierHintTier,
      slotA: atelierHintTier === 2 ? null : slotA,
      slotB: atelierHintTier === 2 ? null : slotB
    });
    const hl = decision.highlightCardId ? cardMap[decision.highlightCardId] : null;
    if (!hl) return null;
    return `${t.hintActive || 'Look for:'} ${getCardText(hl, locale).title}`;
  }, [activeTargetRecipe, activeTargetCard, atelierHintTier, slotA, slotB, cardMap, locale, t.hintActive]);

  const handleAdvanceAtelierHint = useCallback(() => {
    if (!activeTargetRecipe) return;
    const nextTier = (atelierHintTier >= 3 ? 3 : atelierHintTier + 1) as 1 | 2 | 3;
    setAtelierHintTier(nextTier);
    const decision = pickSocraticAtelierHint({
      targetRecipe: activeTargetRecipe,
      tier: nextTier,
      slotA,
      slotB
    });
    if (decision.clearIncompatibleSlot) {
      setSlotA(null);
      setSlotB(null);
    }
    if (decision.highlightCardId) {
      setHintCardId(decision.highlightCardId);
      setResetFiltersNonce((n) => n + 1);
    }
    playPhaseAdvance();
  }, [activeTargetRecipe, atelierHintTier, slotA, slotB]);

  const finalizeNewDiscovery = useCallback(
    (payload: {
      cardId: string;
      recipe: SynthesisRecipe;
      unlockedStage: ChapterStage | null;
      allStagesCleared: boolean;
    }) => {
      recordDiscovery(payload.cardId, sandboxMode);
      triggerSynthFx('success');
      if (payload.unlockedStage || payload.allStagesCleared) {
        playChapterClear();
        burstChapterClear();
      } else {
        playDiscovery();
        burstDiscovery();
      }
      setRecentlyUnlockedIds((prev) =>
        [payload.cardId, ...prev.filter((id) => id !== payload.cardId)].slice(0, 8)
      );
      setAtelierHintTier(0);
      setTargetRecipeIdx(0);
      pushXpToast('+25 XP', t.newDiscovery);
      setBanner({
        kind: 'new_discovery',
        cardId: payload.cardId,
        recipe: payload.recipe,
        unlockedStage: payload.unlockedStage,
        allStagesCleared: payload.allStagesCleared,
        key: Date.now()
      });
      setDrawerState({
        cardId: payload.cardId,
        recipe: payload.recipe,
        isNew: true,
        unlockedStage: payload.unlockedStage,
        allStagesCleared: payload.allStagesCleared
      });
    },
    [recordDiscovery, sandboxMode, triggerSynthFx, pushXpToast, t.newDiscovery]
  );

  const downstreamCardsForDrawer = useMemo(() => {
    if (!drawerState) return [];
    const outIds = courseIndex.outgoingByCardId.get(drawerState.cardId) || [];
    return outIds
      .map((id) => cardMap[id])
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.category !== 'auxiliary'))
      .map((c) => ({ card: c, unlocked: unlockedSet.has(c.id) }));
  }, [drawerState, courseIndex, cardMap, unlockedSet]);

  const handleToggleSandboxMode = useCallback(
    (nextSandbox: boolean) => {
      toggleSandboxMode(nextSandbox);
      setSlotA(null);
      setSlotB(null);
      setHintCardId(null);
      setResetFiltersNonce((n) => n + 1);
      setBanner({ kind: 'idle' });
    },
    [toggleSandboxMode]
  );

  const evaluateSynthesis = useCallback(
    (idA: string, idB: string) => {
      setHintCardId(null);
      const result = evaluateSynthesisPair({
        course,
        idA,
        idB,
        unlockedIds,
        sandboxMode,
        allChaptersCleared
      });

      if (result.kind === 'new_discovery') {
        // Strict Justification Gate in Campaign mode when authored on this recipe
        if (!sandboxMode && result.recipe.justificationCheck) {
          setPendingJustification({
            cardId: result.cardId,
            recipe: result.recipe,
            unlockedStage: result.unlockedStage,
            allStagesCleared: result.allStagesCleared
          });
          setSlotA(null);
          setSlotB(null);
          return;
        }
        finalizeNewDiscovery({
          cardId: result.cardId,
          recipe: result.recipe,
          unlockedStage: result.unlockedStage,
          allStagesCleared: result.allStagesCleared
        });
      } else if (result.kind === 'already_known') {
        playSlotClick('B');
        triggerSynthFx('success');
        setBanner({
          kind: 'already_known',
          cardId: result.cardId,
          recipe: result.recipe,
          key: Date.now()
        });
      } else if (result.kind === 'chapter_locked_recipe') {
        playFizzle();
        triggerSynthFx('fizzle');
        setBanner({ kind: 'chapter_locked_recipe', stage: result.stage, key: Date.now() });
      } else if (result.kind === 'near_miss') {
        playFizzle();
        triggerSynthFx('fizzle');
        setBanner({ kind: 'near_miss', nearMiss: result.nearMiss, key: Date.now() });
      } else if (result.kind === 'self_combine') {
        playFizzle();
        triggerSynthFx('fizzle');
        setBanner({ kind: 'self_combine', key: Date.now() });
      } else {
        playFizzle();
        triggerSynthFx('fizzle');
        const dir = computeDirectionalNearHint({
          targetRecipe: activeTargetRecipe,
          idA,
          idB
        });
        if (dir === 'one_matches_target') {
          setBanner({
            kind: 'hint',
            message:
              t.atelierDirectionalMatch ||
              'One of your selected cards belongs in the Active Target theorem, but the other does not match.',
            key: Date.now()
          });
        } else {
          setBanner({ kind: 'no_reaction', key: Date.now() });
        }
      }
      setSlotA(null);
      setSlotB(null);
    },
    [
      course,
      unlockedIds,
      sandboxMode,
      allChaptersCleared,
      activeTargetRecipe,
      finalizeNewDiscovery,
      t.atelierDirectionalMatch,
      triggerSynthFx
    ]
  );

  const handlePlaceInSlot = useCallback(
    (cardId: string, preferred?: 'A' | 'B') => {
      setRecentlyUnlockedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : prev
      );
      if (preferred === 'A') {
        if (slotB) evaluateSynthesis(cardId, slotB);
        else {
          playSlotClick('A');
          setSlotA(cardId);
        }
        return;
      }
      if (preferred === 'B') {
        if (slotA) evaluateSynthesis(slotA, cardId);
        else {
          playSlotClick('B');
          setSlotB(cardId);
        }
        return;
      }
      if (slotA === cardId) {
        playSlotClick('A');
        setSlotA(null);
        return;
      }
      if (slotB === cardId) {
        playSlotClick('B');
        setSlotB(null);
        return;
      }
      if (!slotA) {
        playSlotClick('A');
        setSlotA(cardId);
      } else if (!slotB) {
        evaluateSynthesis(slotA, cardId);
      } else {
        playSlotClick('A');
        setSlotA(cardId);
        setSlotB(null);
      }
    },
    [slotA, slotB, evaluateSynthesis]
  );

  const handleHint = useCallback(() => {
    setView('atelier');
    setActiveBossId(null);
    const decision = pickHintDecision({
      course,
      unlockedSet,
      sandboxMode,
      highestUnlockedStageIndex,
      activeStageIndex,
      slotA,
      slotB
    });
    if (!decision) {
      setHintCardId(null);
      setBanner({ kind: 'hint', message: t.allDiscovered, key: Date.now() });
      return;
    }
    if (decision.clearIncompatibleSlot) {
      setSlotA(null);
      setSlotB(null);
    }
    playPhaseAdvance();
    setResetFiltersNonce((n) => n + 1);
    setHintCardId(decision.cardId);
    setBanner({ kind: 'hint', message: t.hintActive, key: Date.now() });
  }, [
    course,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    slotA,
    slotB,
    t.allDiscovered,
    t.hintActive
  ]);

  const handleLoadFromConstellation = useCallback(
    (inputA: string, inputB?: string) => {
      setView('atelier');
      setActiveBossId(null);
      setResetFiltersNonce((n) => n + 1);
      setSlotA(inputA);
      setSlotB(null);
      setHintCardId(inputB || null);
      playSlotClick('A');
      setBanner({ kind: 'hint', message: t.hintActive, key: Date.now() });
    },
    [t.hintActive]
  );

  // Global keyboard shortcuts ('H' for hint, 'Alt+T' for AI Tutor, 'Escape' closes topmost layer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.key === 'h' || e.key === 'H') && !isTyping && !e.ctrlKey && !e.metaKey && view === 'atelier') {
        if (document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        handleHint();
      } else if ((e.key === 't' || e.key === 'T') && e.altKey && !isTyping) {
        e.preventDefault();
        setAiDrawerOpen((open) => !open);
      } else if (e.key === 'Escape') {
        if (showResetModal) {
          setShowResetModal(false);
        } else if (showSettingsMenu) {
          setShowSettingsMenu(false);
        } else if (aiDrawerOpen && !aiConfig.docked) {
          setAiDrawerOpen(false);
        } else if (view === 'atelier' && atelierSearchOpen) {
          setAtelierSearchOpen(false);
        } else if (view === 'exercises' && practiceSearchOpen) {
          setPracticeSearchOpen(false);
        } else if (
          !drawerState &&
          !showGuideModal &&
          !tourActive &&
          !showTodaySession &&
          !showSyncModal &&
          !pendingJustification &&
          !pendingImport &&
          (slotA || slotB)
        ) {
          setSlotA(null);
          setSlotB(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    view,
    handleHint,
    showSettingsMenu,
    aiDrawerOpen,
    aiConfig.docked,
    showResetModal,
    showGuideModal,
    tourActive,
    showTodaySession,
    showSyncModal,
    pendingJustification,
    pendingImport,
    drawerState,
    atelierSearchOpen,
    practiceSearchOpen,
    slotA,
    slotB
  ]);

  const handleConfirmReset = () => {
    clearCourseTutorThreads(course.courseId);
    resetActiveCourse();
    setSlotA(null);
    setSlotB(null);
    setHintCardId(null);
    setResetFiltersNonce((n) => n + 1);
    setCourseResetEpoch((n) => n + 1);
    setBanner({ kind: 'idle' });
    setActiveBossId(null);
    setShowResetModal(false);
  };

  const handleBossVictory = useCallback(
    (bossId: string) => {
      if (recordBossVictory(bossId)) {
        pushXpToast('+150 XP', t.bossVictoryTitle);
      }
    },
    [recordBossVictory, pushXpToast, t.bossVictoryTitle]
  );

  const handleRecordExerciseAttempt = useCallback(
    (payload: ExerciseAttemptPayload) => {
      if (payload.misconceptionTags && payload.misconceptionTags.length > 0) {
        for (const tag of payload.misconceptionTags) {
          recordMisconception(tag, payload.exercise.id);
        }
      }
      const { outcome, isEffectivelyCorrect } = recordExerciseAttempt(payload);
      const hitMastered = outcome.promoted && outcome.nextLevel === 'mastered';
      const toastMsg: { text: string; sub?: string } | null =
        outcome.xpEarned > 0
          ? {
              text: `+${outcome.xpEarned} XP`,
              sub:
                outcome.nextLevel === 'mastered'
                  ? `👑 ${t.masteryMastered}!`
                  : outcome.promoted
                  ? `★ ${outcome.nextLevel === 'proficient' ? t.masteryProficient : t.masteryFamiliar}!`
                  : outcome.multiplier > 1
                  ? `🔥 ${outcome.multiplier}× Combo`
                  : undefined
            }
          : null;

      playExerciseResult(isEffectivelyCorrect, outcome.nextCombo);
      if (hitMastered) burstMasteryUp();
      if (toastMsg) {
        pushXpToast(toastMsg.text, toastMsg.sub);
      }
      return outcome.xpEarned;
    },
    [
      recordExerciseAttempt,
      recordMisconception,
      pushXpToast,
      t.masteryFamiliar,
      t.masteryMastered,
      t.masteryProficient
    ]
  );

  const handleCompleteVisualChallenge = useCallback(
    (challengeKey: string, xpReward: number = 20) => {
      if (completeVisualChallenge(challengeKey, xpReward)) {
        pushXpToast(`+${xpReward} XP`, t.visualChallengeSolvedToast || 'Visual Challenge Verified!');
      }
    },
    [completeVisualChallenge, pushXpToast, t.visualChallengeSolvedToast]
  );

  const handleRecordExamBatch = useCallback(
    (
      attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
      mode: 'mock' | 'mastery',
      preRecordedXp?: number
    ) => {
      const { totalXp, promotions } = recordExamBatch(attempts, mode, preRecordedXp);
      if (totalXp > 0) {
        if (promotions > 0) {
          playDiscovery();
          burstMasteryUp();
        } else {
          playExerciseResult(true, 2);
        }
        pushXpToast(
          `+${totalXp} XP`,
          promotions > 0 ? `👑 ${promotions}× ${t.masteryUpToast}` : undefined
        );
      }
    },
    [recordExamBatch, pushXpToast, t.masteryUpToast]
  );

  const handleUpdateLatestExamHistory = updateLatestExamHistory;

  const handleRecordCardRecall = useCallback(
    (cardId: string, rating: SelfCheckConfidence) => {
      const { xpEarned } = recordCardRecall(cardId, rating);
      playExerciseResult(rating !== 'again', rating === 'easy' ? 3 : 1);
      if (xpEarned > 0) {
        pushXpToast(`+${xpEarned} XP`, t.flashcardsTab);
      }
    },
    [recordCardRecall, pushXpToast, t.flashcardsTab]
  );

  const handleSolveCounterexample = useCallback(
    (key: string, xp: number, label: string) => {
      if (recordCounterexampleSolved(key, xp) && xp > 0) {
        playExerciseResult(true, 2);
        pushXpToast(`+${xp} XP`, label);
      }
    },
    [recordCounterexampleSolved, pushXpToast]
  );

  const handleExportProgress = async () => {
    const json = exportAllProgressJson(courses, progressByCourse, locale);
    const filename = `trivial-progress-${getTodayKey()}.json`;
    const outcome = await shareOrDownloadJson(filename, json, t.backupSectionTitle);
    setShowSettingsMenu(false);
    if (outcome !== 'cancelled') {
      pushXpToast(t.exportDoneToast);
    }
  };

  const handleImportProgressFile = (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      pushXpToast(t.importErrorToast);
      setShowSettingsMenu(false);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      pushXpToast(t.importErrorToast);
      setShowSettingsMenu(false);
    };
    reader.onload = () => {
      const parsed = parseImportedProgressJson(String(reader.result || ''), courses);
      if (parsed) {
        setPendingImport(parsed);
      } else {
        pushXpToast(t.importErrorToast);
      }
      setShowSettingsMenu(false);
    };
    reader.readAsText(file);
  };

  const activeBoss = useMemo(
    () => (activeBossId ? course.bosses.find((b) => b.id === activeBossId) || null : null),
    [activeBossId, course.bosses]
  );

  const progressPct = Math.round((unlockedCollectible / Math.max(1, totalCollectible)) * 100);
  const comboMultiplier = getComboMultiplier(activeProgress.comboStreak);

  const activeAiCard = useMemo(
    () => (drawerState ? cardMap[drawerState.cardId] || null : aiActiveCard),
    [drawerState, cardMap, aiActiveCard]
  );

  const resolvedExercise = useMemo(() => {
    if (aiActiveExercise) return aiActiveExercise;
    if (view === 'exercises' && liveProofRef.current.exerciseId) {
      return course.exercises.find((e) => e.id === liveProofRef.current.exerciseId) || null;
    }
    return null;
    // liveProofNonce refreshes resolvedExercise when the student starts drafting in ProofWorkspace
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiActiveExercise, view, course.exercises, liveProofNonce]);

  const aiPrerequisites = useMemo(() => {
    return computePrerequisiteDiagnostics({
      course,
      locale,
      unlockedSet,
      cardRecall: activeProgress.cardRecall,
      exerciseMastery: activeProgress.exerciseMastery,
      activeExercise: resolvedExercise,
      activeCard: activeAiCard,
      activeBoss
    });
  }, [
    course,
    locale,
    unlockedSet,
    activeProgress.cardRecall,
    activeProgress.exerciseMastery,
    resolvedExercise,
    activeAiCard,
    activeBoss
  ]);

  const aiRecentMistakeTitles = useMemo(() => {
    return course.exercises
      .filter((ex) => {
        const rec = activeProgress.exerciseMastery[ex.id];
        return rec && (rec.confidence === 'again' || (rec.attempts > 0 && rec.correctCount === 0));
      })
      .sort(
        (a, b) =>
          (activeProgress.exerciseMastery[b.id]?.lastPracticedAt || 0) -
          (activeProgress.exerciseMastery[a.id]?.lastPracticedAt || 0)
      )
      .slice(0, 4)
      .map((ex) => getLocalizedText(ex.title, locale));
  }, [course.exercises, activeProgress.exerciseMastery, locale]);

  const misconceptionSummary = useMemo(
    () =>
      Object.entries(activeProgress.misconceptionLog || {})
        .filter(([, rec]) => rec && rec.count > 0)
        .map(([tag, rec]) => ({
          tag: tag as keyof NonNullable<CourseProgressState['misconceptionLog']>,
          count: rec?.count ?? 0,
          lastSeenAt: rec?.lastSeenAt ?? 0
        }))
        .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt),
    [activeProgress.misconceptionLog]
  );

  const handleDraftSnapshotChange = useCallback(
    (snap: { exerciseId: string; draftText: string; imageDataUrl: string | null }) => {
      liveProofRef.current = snap;
      setLiveProofNonce((n) => n + 1);
    },
    []
  );

  const getLiveProofSnapshot = useCallback(
    () => ({
      draftText: liveProofRef.current.draftText,
      imageDataUrl: liveProofRef.current.imageDataUrl
    }),
    []
  );

  const atelierWorkspaceSnapshot = useMemo(() => {
    if (view !== 'atelier' || (!slotA && !slotB)) return undefined;
    const aTitle = slotA && cardMap[slotA] ? getCardText(cardMap[slotA], locale).title : 'empty';
    const bTitle = slotB && cardMap[slotB] ? getCardText(cardMap[slotB], locale).title : 'empty';
    return `Synthesis Atelier slots: Slot A = ${aTitle}, Slot B = ${bTitle}`;
  }, [view, slotA, slotB, cardMap, locale]);

  const { companionStatus, pendingCritiques, acknowledgeCritique } = useCompanionSync({
    config: companionConfig,
    activeCourseId: course.courseId,
    locale,
    view,
    sandboxMode,
    workspaceSnapshot: atelierWorkspaceSnapshot,
    activeTargetCardId: view === 'atelier' ? activeTargetCard?.id ?? null : null,
    atelierHintTier: view === 'atelier' ? atelierHintTier : 0,
    activeExerciseId: resolvedExercise?.id ?? null,
    activeCardId: activeAiCard?.id ?? null,
    activeBossId: activeBoss?.id ?? null,
    activeGuidedTier:
      resolvedExercise?.id && activeProgress.guidedTierByExercise
        ? activeProgress.guidedTierByExercise[resolvedExercise.id] ?? null
        : null,
    progressByCourse,
    getLiveProofSnapshot,
    snapshotNonce: liveProofNonce,
    onConfigExternalChange: setCompanionConfig
  });

  const handleApplyAutoMergedProgress = useCallback(
    (nextByCourse: Record<string, CourseProgressState>, nextLocale: Locale) => {
      importProgress(nextByCourse, nextLocale);
    },
    [importProgress]
  );

  const githubSync = useGitHubAutoSync({
    config: githubConfig,
    detailsReady,
    courses,
    progressByCourse,
    locale,
    onConfigExternalChange: setGitHubConfig,
    onApplyMergedProgress: handleApplyAutoMergedProgress
  });

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const { progressByCourse: nextByCourse, locale: nextLocale, githubSha, githubEtag } =
      pendingImport;
    importProgress(nextByCourse, nextLocale);
    if (githubSha) {
      githubSync.recordManualPullConfirmed(githubSha, githubEtag, nextByCourse, nextLocale);
    }
    setPendingImport(null);
    pushXpToast(t.importDoneToast);
  };

  const handleUpdateCompanionConfig = useCallback((next: CompanionSyncConfig) => {
    setCompanionConfig(next);
    saveCompanionSyncConfig(next);
  }, []);

  const handleUpdateGitHubConfig = useCallback((next: GitHubSyncConfig) => {
    setGitHubConfig(next);
    saveGitHubSyncConfig(next);
  }, []);

  const aiContext: AiTutorContext = useMemo(() => {
    const weakChapterLabels = masterySummary.chapterStats
      .filter((ch) => ch.isUnlocked && ch.masteryPct < 70)
      .slice(0, 3)
      .map((ch) => getLocalizedText(ch.stage.shortTitle, locale));

    const activeStageObj =
      (resolvedExercise
        ? course.chapterStages.find((st) => st.id === resolvedExercise.stageId)
        : null) ||
      course.chapterStages[activeStageIndex] ||
      null;
    const activeChapterSummary = activeStageObj
      ? `${getLocalizedText(activeStageObj.shortTitle, locale)} (${
          activeStageObj.theoremIds.filter((tid) => unlockedSet.has(tid)).length
        }/${activeStageObj.theoremIds.length} theorems unlocked)`
      : undefined;

    const activeAtelierTarget =
      view === 'atelier' && activeTargetCard
        ? {
            cardId: activeTargetCard.id,
            chapterRef: activeTargetCard.chapterRef,
            title: getCardText(activeTargetCard, locale).title,
            shortDesc: getCardText(activeTargetCard, locale).shortDesc,
            formulaLatex: activeTargetCard.formulaLatex,
            hintTier: atelierHintTier
          }
        : null;

    const activeDraftText =
      resolvedExercise && liveProofRef.current.exerciseId === resolvedExercise.id
        ? liveProofRef.current.draftText.trim() || undefined
        : undefined;

    return {
      course,
      locale,
      view,
      sandboxMode,
      activeChapterSummary,
      activeAtelierTarget,
      activeCard: activeAiCard,
      activeExercise: resolvedExercise,
      activeBoss,
      masteryPct: masterySummary.overallPct,
      weakChapterLabels,
      unlockedCardIds: unlockedIds,
      prerequisites: aiPrerequisites,
      recentMistakeTitles: aiRecentMistakeTitles,
      workspaceSnapshot: atelierWorkspaceSnapshot,
      misconceptionSummary,
      semesterWeek: activeProgress.semesterWeek ?? null,
      activeGuidedTier:
        resolvedExercise?.id && activeProgress.guidedTierByExercise
          ? activeProgress.guidedTierByExercise[resolvedExercise.id]
          : undefined,
      activeDraftText,
      cardRecallMap: activeProgress.cardRecall,
      exerciseMasteryMap: activeProgress.exerciseMastery
    };
    // liveProofNonce refreshes activeDraftText when the student pauses typing in ProofWorkspace
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    course,
    locale,
    view,
    sandboxMode,
    activeStageIndex,
    unlockedSet,
    activeTargetCard,
    atelierHintTier,
    activeAiCard,
    resolvedExercise,
    activeBoss,
    masterySummary,
    unlockedIds,
    aiPrerequisites,
    aiRecentMistakeTitles,
    atelierWorkspaceSnapshot,
    misconceptionSummary,
    activeProgress.semesterWeek,
    activeProgress.guidedTierByExercise,
    activeProgress.cardRecall,
    activeProgress.exerciseMastery,
    cardMap,
    liveProofNonce
  ]);

  const isAiDockedOpen = aiDrawerOpen && Boolean(aiConfig.docked);
  const showHeaderSearch =
    view === 'atelier' || (view === 'exercises' && exerciseSubMode === 'practice');
  const headerSearchOpen = view === 'atelier' ? atelierSearchOpen : practiceSearchOpen;
  const headerSearchActiveCount =
    view === 'atelier' ? atelierFilterCount : practiceFilterCount;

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
        craftableNowCount={craftableNowCount}
        dueCount={masterySummary.dueCount}
        swissGrade={masterySummary.swissGrade}
        unlockedCollectible={unlockedCollectible}
        totalCollectible={totalCollectible}
        progressPct={progressPct}
        xp={activeProgress.xp}
        comboMultiplier={comboMultiplier}
        aiConfig={aiConfig}
        sfxMuted={sfxMuted}
        theme={theme}
        sandboxMode={sandboxMode}
        showSearchToggle={showHeaderSearch}
        searchOpen={headerSearchOpen}
        searchActiveCount={headerSearchActiveCount}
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
            setAiActiveExercise(null);
            setAiActiveCard(null);
          }
          if (nextView !== 'bosses') setActiveBossId(null);
        }}
        onToggleSandboxMode={handleToggleSandboxMode}
        onToggleSearch={() => {
          if (view === 'atelier') setAtelierSearchOpen((o) => !o);
          else if (view === 'exercises') setPracticeSearchOpen((o) => !o);
        }}
        onHint={handleHint}
        onOpenAiTutor={() => setAiDrawerOpen(true)}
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

      {view === 'atelier' && (
        <ErrorBoundary label={t.atelierTab} resetKey={`${course.courseId}:atelier`} retryLabel={t.aiRetryBtn}>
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
            slotA={slotA}
            slotB={slotB}
            synthFx={synthFx}
            banner={banner}
            hintCardId={hintCardId}
            recentlyUnlockedIds={recentlyUnlockedIds}
            resetFiltersNonce={resetFiltersNonce}
            onPlaceInSlot={handlePlaceInSlot}
            onClearSlotA={() => setSlotA(null)}
            onClearSlotB={() => setSlotB(null)}
            onClearBothSlots={() => {
              setSlotA(null);
              setSlotB(null);
            }}
            searchOpen={atelierSearchOpen}
            onSetSearchOpen={setAtelierSearchOpen}
            onActiveFilterCountChange={setAtelierFilterCount}
            onOpenSettings={() => {
              setAtelierSearchOpen(false);
              setShowSettingsMenu(true);
            }}
            showWelcomeBanner={!guideSeen}
            onOpenGuide={() => setShowGuideModal(true)}
            onStartTour={() => setTourActive(true)}
            onDismissWelcome={markGuideSeen}
            targetRecipe={activeTargetRecipe}
            targetCard={activeTargetCard}
            targetIndex={clampedTargetIdx}
            totalTargets={activeStageTargets.length}
            atelierHintTier={atelierHintTier}
            atelierHintText={atelierHintText}
            onPrevTarget={() => {
              if (activeStageTargets.length === 0) return;
              setTargetRecipeIdx(
                (i) => (i - 1 + activeStageTargets.length) % activeStageTargets.length
              );
              setAtelierHintTier(0);
              setHintCardId(null);
            }}
            onNextTarget={() => {
              if (activeStageTargets.length === 0) return;
              setTargetRecipeIdx((i) => (i + 1) % activeStageTargets.length);
              setAtelierHintTier(0);
              setHintCardId(null);
            }}
            onAdvanceAtelierHint={handleAdvanceAtelierHint}
            todayPlan={detailsReady ? todayPlan : null}
            onStartTodaySession={() => setShowTodaySession(true)}
            onDismissBanner={() => setBanner({ kind: 'idle' })}
            onInspectCard={setDrawerState}
          />
        </ErrorBoundary>
      )}

      {view === 'constellation' && (
        <ErrorBoundary label={t.constellationTab} resetKey={`${course.courseId}:constellation`} retryLabel={t.aiRetryBtn}>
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
                onInspectCard={(cardId) =>
                  setDrawerState({
                    cardId,
                    recipe: recipeByOutput[cardId] || null,
                    isNew: false
                  })
                }
                onPracticeStage={(stageId) => {
                  setView('exercises');
                  setExerciseNavSignal({
                    subMode: 'practice',
                    stageId,
                    onlyDue: false,
                    nonce: Date.now()
                  });
                }}
                onLoadIntoAtelier={handleLoadFromConstellation}
                recentlyUnlockedId={recentlyUnlockedIds[0] || null}
                heightClass="h-[calc(100dvh-185px)] min-h-[500px]"
              />
            </Suspense>
          </main>
        </ErrorBoundary>
      )}

      {view === 'bosses' && activeBoss && (
        <ErrorBoundary label={t.bossesTab} resetKey={`${course.courseId}:boss:${activeBoss.id}`} retryLabel={t.aiRetryBtn}>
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
                onVictory={handleBossVictory}
                onBack={() => setActiveBossId(null)}
                onRecordMisconception={recordMisconception}
                onAskAiBoss={(prompt) => {
                  setAiActiveExercise(null);
                  setAiActiveCard(null);
                  if (prompt) setAiPendingPrompt(prompt);
                  setAiDrawerOpen(true);
                }}
              />
            </Suspense>
          </main>
        </ErrorBoundary>
      )}

      {view === 'bosses' && !activeBoss && (
        <ErrorBoundary label={t.bossesTab} resetKey={`${course.courseId}:bosses`} retryLabel={t.aiRetryBtn}>
          {!detailsReady ? (
            <ViewLoadingFallback
              error={detailsError}
              retryLabel={t.aiRetryBtn}
              onRetry={() => setDetailsRetryNonce((n) => n + 1)}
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
        <ErrorBoundary label={t.exercisesTab} resetKey={`${course.courseId}:exercises`} retryLabel={t.aiRetryBtn}>
          <main className="flex-1">
            {!detailsReady ? (
              <ViewLoadingFallback
                error={detailsError}
                retryLabel={t.aiRetryBtn}
                onRetry={() => setDetailsRetryNonce((n) => n + 1)}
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
                todayPlan={todayPlan}
                sandboxMode={sandboxMode}
                locale={locale}
                t={t}
                aiConfig={aiConfig}
                aiContext={aiContext}
                navSignal={exerciseNavSignal}
                practiceSearchOpen={practiceSearchOpen}
                onSetPracticeSearchOpen={setPracticeSearchOpen}
                onSubModeChange={setExerciseSubMode}
                onActiveFilterCountChange={setPracticeFilterCount}
                resetEpoch={courseResetEpoch}
                onRecordAttempt={handleRecordExerciseAttempt}
                onRecordExamBatch={handleRecordExamBatch}
                onUpdateLatestExamHistory={handleUpdateLatestExamHistory}
                onRecordCardRecall={handleRecordCardRecall}
                onUpdateCardStage={setFlashcardStage}
                onGuidedTierChange={advanceGuidedTier}
                onRecordMisconception={recordMisconception}
                onMissCounterexample={(key, tag, sourceId) =>
                  markCounterexampleMissed(key, tag, sourceId)
                }
                onCompleteVisualChallenge={handleCompleteVisualChallenge}
                onStartTodaySession={() => setShowTodaySession(true)}
                onSolveCounterexample={handleSolveCounterexample}
                onInspectCard={(cardId) =>
                  setDrawerState({
                    cardId,
                    recipe: recipeByOutput[cardId] || null,
                    isNew: false
                  })
                }
                onAskAiExercise={(exercise, prompt, handoff) => {
                  setAiActiveCard(null);
                  setAiActiveExercise(exercise);
                  if (handoff) {
                    setAiPendingHandoff({ ...handoff, exercise, prompt, nonce: Date.now() });
                  } else if (prompt) {
                    setAiPendingPrompt(prompt);
                  }
                  setAiDrawerOpen(true);
                }}
                onAskAiCard={(card, prompt) => {
                  setAiActiveExercise(null);
                  setAiActiveCard(card);
                  if (prompt) setAiPendingPrompt(prompt);
                  setAiDrawerOpen(true);
                }}
                stagedCritiques={pendingCritiques}
                onAcknowledgeCritique={(id) => void acknowledgeCritique(id)}
                onDraftSnapshotChange={handleDraftSnapshotChange}
              />
            </Suspense>
            )}
          </main>
        </ErrorBoundary>
      )}

      {view === 'progress' && (
        <ErrorBoundary label={t.progressTab} resetKey={`${course.courseId}:progress`} retryLabel={t.aiRetryBtn}>
          <main className="flex-1 overflow-y-auto">
            {!detailsReady ? (
              <ViewLoadingFallback
                error={detailsError}
                retryLabel={t.aiRetryBtn}
                onRetry={() => setDetailsRetryNonce((n) => n + 1)}
              />
            ) : (
            <Suspense fallback={<ViewLoadingFallback />}>
              <MasteryDashboard
                course={course}
                cardMap={cardMap}
                progress={activeProgress}
                locale={locale}
                t={t}
                onStartTodaySession={() => setShowTodaySession(true)}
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
                onSetSemesterWeek={setSemesterWeek}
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
                onInspectCard={(cardId) =>
                  setDrawerState({
                    cardId,
                    recipe: recipeByOutput[cardId] || null,
                    isNew: false
                  })
                }
                onOpenAiTutor={(prompt) => {
                  setAiActiveExercise(null);
                  setAiActiveCard(null);
                  if (prompt) setAiPendingPrompt(prompt);
                  setAiDrawerOpen(true);
                }}
              />
            </Suspense>
            )}
          </main>
        </ErrorBoundary>
      )}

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
        onCompleteVisualChallenge={handleCompleteVisualChallenge}
        onAskAi={(card) => {
          setAiActiveExercise(null);
          setAiActiveCard(card);
          setAiDrawerOpen(true);
        }}
      />

      {/* Strict Campaign Justification Gate Modal */}
      {pendingJustification &&
        cardMap[pendingJustification.cardId] &&
        cardMap[pendingJustification.recipe.inputs[0]] &&
        cardMap[pendingJustification.recipe.inputs[1]] && (
          <Suspense fallback={null}>
            <JustificationGateModal
              recipe={pendingJustification.recipe}
              outputCard={cardMap[pendingJustification.cardId]}
              inputCardA={cardMap[pendingJustification.recipe.inputs[0]]}
              inputCardB={cardMap[pendingJustification.recipe.inputs[1]]}
              locale={locale}
              t={t}
              onPass={() => {
                const payload = pendingJustification;
                setPendingJustification(null);
                finalizeNewDiscovery(payload);
              }}
              onWrongAttempt={(tag: MisconceptionTag | undefined) => {
                if (tag) recordMisconception(tag, pendingJustification.recipe.id);
              }}
              onCancel={() => setPendingJustification(null)}
            />
          </Suspense>
        )}

      {/* Adaptive "Today's Session" Coach Runner Modal */}
      {showTodaySession && (
        <Suspense fallback={null}>
          <TodaySessionRunner
            plan={todayPlan}
            course={course}
            cardMap={cardMap}
            locale={locale}
            t={t}
            onOpenFlashcards={() => {
              setView('exercises');
              setExerciseNavSignal({ subMode: 'flashcards', nonce: Date.now() });
            }}
            onOpenCounterexamples={() => {
              setView('exercises');
              setExerciseNavSignal({ subMode: 'counterexamples', nonce: Date.now() });
            }}
            onOpenExercise={(stageId) => {
              setView('exercises');
              setExerciseNavSignal({
                subMode: 'practice',
                stageId,
                onlyDue: false,
                nonce: Date.now()
              });
            }}
            onInspectCard={(cardId) =>
              setDrawerState({
                cardId,
                recipe: recipeByOutput[cardId] || null,
                isNew: false
              })
            }
            onClose={() => setShowTodaySession(false)}
          />
        </Suspense>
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
              onClose={() => setAiDrawerOpen(false)}
              onUpdateConfig={handleUpdateAiConfig}
              onOpenSyncModal={() => setShowSyncModal(true)}
              onConsumePendingPrompt={() => setAiPendingPrompt(null)}
              onConsumePendingHandoff={() => setAiPendingHandoff(null)}
              onInspectCard={(cardId) =>
                setDrawerState({
                  cardId,
                  recipe: recipeByOutput[cardId] || null,
                  isNew: false
                })
              }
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
              onClose={() => setShowSyncModal(false)}
              companionConfig={companionConfig}
              companionStatus={companionStatus}
              onUpdateCompanionConfig={handleUpdateCompanionConfig}
              githubConfig={githubConfig}
              githubSyncStatus={githubSync.status}
              githubLastSyncedAt={githubSync.lastSyncedAt}
              githubLastError={githubSync.lastError}
              githubPendingDirty={githubSync.pendingDirty}
              onUpdateGitHubConfig={handleUpdateGitHubConfig}
              onGitHubSyncNow={githubSync.syncNow}
              onGitHubManualPush={githubSync.manualPush}
              onGitHubManualPull={githubSync.manualPullPreview}
              courses={courses}
              progressByCourse={progressByCourse}
              locale={locale}
              t={t}
              onApplyRemoteProgress={(nextProgress, nextLocale, meta) => {
                setPendingImport({
                  progressByCourse: nextProgress,
                  locale: nextLocale,
                  exportedAt: meta?.exportedAt,
                  githubSha: meta?.sha,
                  githubEtag: meta?.etag
                });
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Stacked Floating XP & Mastery Toasts (raised above Atelier mobile dock on <768px) */}
      <XpToastStack toasts={xpToasts} view={view} />

      {showGuideModal && (
        <ErrorBoundary label={t.guideModalTitle} resetKey={`${course.courseId}:guide`} retryLabel={t.aiRetryBtn}>
          <Suspense fallback={null}>
            <OnboardingGuideModal
              isOpen={showGuideModal}
              t={t}
              onClose={() => {
                setShowGuideModal(false);
                markGuideSeen();
              }}
              onStartTour={() => {
                setShowGuideModal(false);
                setTourActive(true);
              }}
              onNavigateView={(nextView) => {
                setView(nextView);
                if (nextView !== 'bosses') setActiveBossId(null);
              }}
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
              onSelectView={(nextView) => {
                setView(nextView);
                if (nextView !== 'bosses') setActiveBossId(null);
              }}
              onFinish={() => {
                setTourActive(false);
                markGuideSeen();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Non-blocking PWA Update Banner (raised above Atelier mobile dock on <768px) */}
      {swUpdateReg && (
        <SwUpdateBanner
          view={view}
          t={t}
          onApply={handleApplySwUpdate}
          onDismiss={() => setSwUpdateReg(null)}
        />
      )}

      {/* Import Confirmation Modal */}
      <ImportConfirmModal
        pendingImport={pendingImport}
        courses={courses}
        locale={locale}
        t={t}
        onCancel={() => setPendingImport(null)}
        onConfirm={handleConfirmImport}
      />

      {/* Reset Confirmation Modal */}
      <ResetConfirmModal
        open={showResetModal}
        t={t}
        onCancel={() => setShowResetModal(false)}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
}
