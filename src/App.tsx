import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  AppView,
  ChapterStage,
  CourseProgressState,
  Locale,
  MathCard,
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
  evaluateSynthesisPair,
  getCraftableUndiscoveredRecipes,
  pickHintDecision
} from './utils/synthesis';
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
import {
  disableStudyReminders,
  enableStudyReminders,
  getPendingSwUpdate,
  loadStudyReminderConfig,
  parseStartupShortcut,
  requestPersistentStorage,
  saveStudyReminderConfig,
  shareOrDownloadJson,
  syncReminderScheduleToIdb,
  updateAppBadge,
  useInstallPrompt,
  type ReminderPermissionStatus,
  type StudyReminderConfig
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
import { ModalShell } from './components/shared/ModalShell';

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

function ViewLoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center py-16 text-xs text-ink-muted">
      <div className="w-5 h-5 rounded-full border-2 border-line border-t-brand animate-spin" />
    </div>
  );
}

export function App() {
  const [courses, setCourses] = useState(() => getLoadedCourses());
  const [detailsReady, setDetailsReady] = useState(() => areCourseDetailsLoaded());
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
    importProgress
  } = useCourseProgress(courses, activeCourseId, course, onStorageError);

  // Load lazy exercise & counterexample chunks right after first paint (or immediately for Exercises/Progress)
  useEffect(() => {
    if (detailsReady) return;
    let cancelled = false;
    const kickOff = () => {
      void ensureCourseDetailsLoaded()
        .then((nextCourses) => {
          if (!cancelled) {
            setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
            setDetailsReady(true);
          }
        })
        .catch(() => {});
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(kickOff, { timeout: 1200 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const tid = window.setTimeout(kickOff, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
  }, [detailsReady]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    let cancelled = false;
    void Promise.all([
      ensureUiLocaleLoaded(locale),
      ensureCurriculumLocaleLoaded(locale)
    ])
      .then(([_uiDict, nextCourses]) => {
        if (!cancelled) {
          setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
          setUiLocaleVersion((v) => v + 1);
        }
      })
      .catch(() => {
        // Keep canonical DE text rendered if offline overlay chunk fails to load
      });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  // Non-blocking PWA Service Worker update notification (avoids wiping active exams/proofs)
  const [swUpdateReg, setSwUpdateReg] = useState<ServiceWorkerRegistration | null>(() =>
    getPendingSwUpdate()
  );
  useEffect(() => {
    const onSwUpdate = (e: Event) => {
      const reg = (e as CustomEvent<{ registration?: ServiceWorkerRegistration }>).detail?.registration;
      if (reg) setSwUpdateReg(reg);
    };
    window.addEventListener('trivial:sw-update', onSwUpdate);
    return () => window.removeEventListener('trivial:sw-update', onSwUpdate);
  }, []);

  const handleApplySwUpdate = useCallback(() => {
    if (!swUpdateReg?.waiting) {
      window.location.reload();
      return;
    }
    (window as unknown as { __trivialSwReloadApproved?: boolean }).__trivialSwReloadApproved = true;
    swUpdateReg.waiting.postMessage({ type: 'SKIP_WAITING' });
  }, [swUpdateReg]);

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
  const [exerciseNavSignal, setExerciseNavSignal] = useState<{
    subMode?: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam';
    stageId?: string;
    onlyDue?: boolean;
    nonce: number;
  } | null>(startupShortcut.exerciseNavSignal || null);

  // Clean up startup shortcut query params after consuming them
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      (startupShortcut.view || startupShortcut.exerciseNavSignal) &&
      window.location.search
    ) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [startupShortcut]);

  const activeBossIdRef = useRef<string | null>(null);
  activeBossIdRef.current = activeBossId;
  const swConfirmMsgRef = useRef<string>('Leave active battle?');

  // Handle in-app navigation messages from SW notificationclick without silently wiping an active Boss battle
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === 'TRIVIAL_NAVIGATE' && typeof e.data.search === 'string') {
        if (activeBossIdRef.current && !window.confirm(swConfirmMsgRef.current)) {
          return;
        }
        const parsed = parseStartupShortcut(e.data.search);
        if (parsed.view) {
          setView(parsed.view);
          if (parsed.view !== 'bosses') setActiveBossId(null);
        }
        if (parsed.exerciseNavSignal) {
          setExerciseNavSignal(parsed.exerciseNavSignal);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // PWA persistent storage, install prompt & local spaced-repetition reminders
  useEffect(() => {
    requestPersistentStorage();
  }, []);

  const { canInstall: canInstallApp, promptInstall: handleInstallApp } = useInstallPrompt();
  const [reminderConfig, setReminderConfig] = useState<StudyReminderConfig>(() =>
    loadStudyReminderConfig()
  );
  const [reminderStatus, setReminderStatus] = useState<ReminderPermissionStatus | null>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'badge_only';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return null;
  });

  const handleUpdateReminderConfig = useCallback(async (next: StudyReminderConfig) => {
    setReminderConfig(next);
    saveStudyReminderConfig(next);
    if (next.enabled) {
      const status = await enableStudyReminders();
      setReminderStatus(status);
    } else {
      await disableStudyReminders();
    }
  }, []);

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
  const [resetFiltersNonce, setResetFiltersNonce] = useState<number>(0);
  const [courseResetEpoch, setCourseResetEpoch] = useState<number>(0);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [pendingImport, setPendingImport] = useState<{
    progressByCourse: Record<string, CourseProgressState>;
    locale?: Locale;
  } | null>(null);
  const [drawerState, setDrawerState] = useState<{
    cardId: string;
    recipe: SynthesisRecipe | null;
    isNew: boolean;
    unlockedStage?: ChapterStage | null;
    allStagesCleared?: boolean;
  } | null>(null);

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
    setActiveBossId(null);
    setDrawerState(null);
    setAiActiveExercise(null);
    setAiActiveCard(null);
    setAiPendingPrompt(null);
    setAiPendingHandoff(null);
    setRecentlyUnlockedIds([]);
    try {
      localStorage.setItem('trivial_active_course', course.courseId);
    } catch (_e) {}
  }, [course.courseId]);

  const masterySummary = useMemo(
    () => computeCourseMasterySummary(course, activeProgress),
    [course, activeProgress]
  );

  const t = getUiText(locale);
  swConfirmMsgRef.current = t.resetConfirmTitle || 'Leave active battle?';

  storageWarnCallbackRef.current = () => {
    pushXpToast('⚠', t.storageQuotaWarn);
  };

  // Keep PWA home-screen App Badge and IndexedDB SRS schedule synced (debounced) for background checks
  useEffect(() => {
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
  }, [courses, progressByCourse, reminderConfig, locale, t.studyReminderNotifTitle, t.studyReminderNotifBody]);

  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);
  const defeatedSet = useMemo(() => new Set(defeatedBossIds), [defeatedBossIds]);
  const solvedExerciseSet = useMemo(() => new Set(solvedExerciseIds), [solvedExerciseIds]);
  const solvedCounterexampleSet = useMemo(
    () => new Set(activeProgress.solvedCounterexampleKeys || []),
    [activeProgress.solvedCounterexampleKeys]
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

  const craftableNowCount = useMemo(
    () =>
      new Set(
        getCraftableUndiscoveredRecipes({
          course,
          unlockedSet,
          sandboxMode,
          highestUnlockedStageIndex
        }).map((r) => r.outputCardId)
      ).size,
    [course, unlockedSet, sandboxMode, highestUnlockedStageIndex]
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
        recordDiscovery(result.cardId, sandboxMode);
        triggerSynthFx('success');
        if (result.unlockedStage || result.allStagesCleared) {
          playChapterClear();
          burstChapterClear();
        } else {
          playDiscovery();
          burstDiscovery();
        }
        setRecentlyUnlockedIds((prev) =>
          [result.cardId, ...prev.filter((id) => id !== result.cardId)].slice(0, 8)
        );
        pushXpToast('+25 XP', t.newDiscovery);
        setBanner({
          kind: 'new_discovery',
          cardId: result.cardId,
          recipe: result.recipe,
          unlockedStage: result.unlockedStage,
          allStagesCleared: result.allStagesCleared,
          key: Date.now()
        });
        setDrawerState({
          cardId: result.cardId,
          recipe: result.recipe,
          isNew: true,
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
        setBanner({ kind: 'no_reaction', key: Date.now() });
      }
      setSlotA(null);
      setSlotB(null);
    },
    [
      course,
      unlockedIds,
      sandboxMode,
      allChaptersCleared,
      recordDiscovery,
      pushXpToast,
      t.newDiscovery,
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
        } else if (!drawerState && !showGuideModal && !tourActive && (slotA || slotB)) {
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
    drawerState,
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
    [recordExerciseAttempt, pushXpToast, t.masteryFamiliar, t.masteryMastered, t.masteryProficient]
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

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    importProgress(pendingImport.progressByCourse, pendingImport.locale);
    setPendingImport(null);
    pushXpToast(t.importDoneToast);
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

  const aiPrerequisites = useMemo(() => {
    if (!aiDrawerOpen) return [];
    return computePrerequisiteDiagnostics({
      course,
      locale,
      unlockedSet,
      cardRecall: activeProgress.cardRecall,
      exerciseMastery: activeProgress.exerciseMastery,
      activeExercise: aiActiveExercise,
      activeCard: activeAiCard,
      activeBoss
    });
  }, [
    aiDrawerOpen,
    course,
    locale,
    unlockedSet,
    activeProgress.cardRecall,
    activeProgress.exerciseMastery,
    aiActiveExercise,
    activeAiCard,
    activeBoss
  ]);

  const aiRecentMistakeTitles = useMemo(() => {
    if (!aiDrawerOpen) return [];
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
  }, [aiDrawerOpen, course.exercises, activeProgress.exerciseMastery, locale]);

  const aiContext: AiTutorContext = useMemo(() => {
    const weakChapterLabels = masterySummary.chapterStats
      .filter((ch) => ch.isUnlocked && ch.masteryPct < 70)
      .slice(0, 3)
      .map((ch) => getLocalizedText(ch.stage.shortTitle, locale));

    let workspaceSnapshot: string | undefined;
    if (view === 'atelier' && (slotA || slotB)) {
      const aTitle = slotA && cardMap[slotA] ? getCardText(cardMap[slotA], locale).title : 'empty';
      const bTitle = slotB && cardMap[slotB] ? getCardText(cardMap[slotB], locale).title : 'empty';
      workspaceSnapshot = `Synthesis Atelier slots: Slot A = ${aTitle}, Slot B = ${bTitle}`;
    }

    return {
      course,
      locale,
      view,
      activeCard: activeAiCard,
      activeExercise: aiActiveExercise,
      activeBoss,
      masteryPct: masterySummary.overallPct,
      weakChapterLabels,
      unlockedCardIds: unlockedIds,
      prerequisites: aiPrerequisites,
      recentMistakeTitles: aiRecentMistakeTitles,
      workspaceSnapshot
    };
  }, [
    course,
    locale,
    view,
    activeAiCard,
    aiActiveExercise,
    activeBoss,
    masterySummary,
    unlockedIds,
    aiPrerequisites,
    aiRecentMistakeTitles,
    cardMap,
    slotA,
    slotB
  ]);

  const isAiDockedOpen = aiDrawerOpen && Boolean(aiConfig.docked);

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
        showSettingsMenu={showSettingsMenu}
        onSelectCourse={setActiveCourseId}
        onSelectView={(nextView) => {
          setView(nextView);
          if (nextView !== 'bosses') setActiveBossId(null);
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
            onToggleSandboxMode={handleToggleSandboxMode}
            showWelcomeBanner={!guideSeen}
            onOpenGuide={() => setShowGuideModal(true)}
            onStartTour={() => setTourActive(true)}
            onDismissWelcome={markGuideSeen}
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
                onAskAiBoss={(prompt) => {
                  setAiActiveExercise(null);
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
        </ErrorBoundary>
      )}

      {view === 'exercises' && (
        <ErrorBoundary label={t.exercisesTab} resetKey={`${course.courseId}:exercises`} retryLabel={t.aiRetryBtn}>
          <main className="flex-1">
            {!detailsReady ? (
              <ViewLoadingFallback />
            ) : (
            <Suspense fallback={<ViewLoadingFallback />}>
              <ExerciseLab
                course={course}
                cardMap={cardMap}
                unlockedSet={unlockedSet}
                solvedExerciseIds={solvedExerciseSet}
                solvedCounterexampleKeys={solvedCounterexampleSet}
                masteryMap={activeProgress.exerciseMastery}
                cardRecall={activeProgress.cardRecall || {}}
                sandboxMode={sandboxMode}
                locale={locale}
                t={t}
                aiConfig={aiConfig}
                aiContext={aiContext}
                navSignal={exerciseNavSignal}
                resetEpoch={courseResetEpoch}
                onRecordAttempt={handleRecordExerciseAttempt}
                onRecordExamBatch={handleRecordExamBatch}
                onUpdateLatestExamHistory={handleUpdateLatestExamHistory}
                onRecordCardRecall={handleRecordCardRecall}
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
              <ViewLoadingFallback />
            ) : (
            <Suspense fallback={<ViewLoadingFallback />}>
              <MasteryDashboard
                course={course}
                cardMap={cardMap}
                progress={activeProgress}
                locale={locale}
                t={t}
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
        locale={locale}
        t={t}
        onClose={() => setDrawerState(null)}
        onAskAi={(card) => {
          setAiActiveExercise(null);
          setAiActiveCard(card);
          setAiDrawerOpen(true);
        }}
      />

      {aiDrawerOpen && (
        <ErrorBoundary label={t.aiTutorTitle} resetKey={`${course.courseId}:ai`} retryLabel={t.aiRetryBtn}>
          <Suspense fallback={null}>
            <AiTutorDrawer
              isOpen={aiDrawerOpen}
              config={aiConfig}
              context={aiContext}
              pendingPrompt={aiPendingPrompt}
              pendingHandoff={aiPendingHandoff}
              t={t}
              onClose={() => setAiDrawerOpen(false)}
              onUpdateConfig={handleUpdateAiConfig}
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

      {/* Stacked Floating XP & Mastery Toasts (raised above Atelier mobile dock on <768px) */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed right-[calc(1.25rem+env(safe-area-inset-right))] z-50 flex flex-col items-end gap-2 pointer-events-none ${
          view === 'atelier'
            ? 'bottom-[calc(6.75rem+env(safe-area-inset-bottom))] md:bottom-[calc(1.25rem+env(safe-area-inset-bottom))]'
            : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom))]'
        }`}
      >
        <AnimatePresence>
          {xpToasts.map((toast) => (
            <motion.div
              key={toast.key}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 460, damping: 28 }}
              className="rounded-2xl bg-slate-900/95 border border-amber-400/60 shadow-2xl shadow-amber-500/20 px-4 py-2.5 flex items-center gap-2.5 backdrop-blur-md"
            >
              <span className="text-sm font-black font-mono text-amber-300">{toast.text}</span>
              {toast.sub && (
                <span className="text-xs font-semibold text-emerald-300 border-l border-slate-700 pl-2">
                  {toast.sub}
                </span>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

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
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-[calc(1rem+env(safe-area-inset-left))] z-50 flex items-center gap-3 rounded-xl bg-surface border border-brand/50 px-4 py-2.5 shadow-2xl text-xs sm:text-sm text-ink ${
            view === 'atelier'
              ? 'bottom-[calc(6.75rem+env(safe-area-inset-bottom))] md:bottom-[calc(1rem+env(safe-area-inset-bottom))]'
              : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <span>{t.swUpdateAvailable || 'Update available'}</span>
          <button
            type="button"
            onClick={handleApplySwUpdate}
            className="px-2.5 py-1 rounded-lg bg-brand text-ink-inverse font-semibold hover:opacity-90 transition"
          >
            {t.swUpdateReload || 'Reload'}
          </button>
          <button
            type="button"
            onClick={() => setSwUpdateReg(null)}
            aria-label={t.close || 'Close'}
            className="text-ink-muted hover:text-ink transition px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Import Confirmation Modal */}
      <ModalShell
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        ariaLabel={t.importConfirmTitle}
        dialogClassName="animate-pop w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
      >
        <div className="space-y-2">
          <h3 className="text-base font-bold text-amber-300">{t.importConfirmTitle}</h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t.importConfirmBody}</p>
          {pendingImport && (
            <ul className="space-y-1.5 rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-200 font-mono">
              {Object.entries(pendingImport.progressByCourse).map(([cid, state]) => {
                const matchedCourse = courses.find((c) => c.courseId === cid);
                const courseTitle = matchedCourse
                  ? getLocalizedText(matchedCourse.shortLabel, locale)
                  : cid;
                const line = (t.importCourseSummaryLine || '{course}: {cards} · {exercises} · {bosses} · {xp} XP')
                  .replace('{course}', courseTitle)
                  .replace('{cards}', String(state.unlockedIds.length))
                  .replace('{exercises}', String(state.solvedExerciseIds.length))
                  .replace('{bosses}', String(state.defeatedBossIds.length))
                  .replace('{xp}', String(state.xp));
                return <li key={cid}>{line}</li>;
              })}
            </ul>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPendingImport(null)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
          >
            {t.importConfirmBtn}
          </button>
        </div>
      </ModalShell>

      {/* Reset Confirmation Modal */}
      <ModalShell
        open={showResetModal}
        onClose={() => setShowResetModal(false)}
        ariaLabel={t.resetConfirmTitle}
        dialogClassName="animate-pop w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
      >
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-rose-300">{t.resetConfirmTitle}</h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t.resetConfirmBody}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowResetModal(false)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirmReset}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition"
          >
            {t.confirmReset}
          </button>
        </div>
      </ModalShell>
    </div>
  );
}
