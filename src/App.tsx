import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  ChapterStage,
  CourseProgressState,
  Locale,
  MathCard,
  PracticeExercise,
  SelfCheckConfidence,
  SynthesisRecipe
} from './types';
import { UI_TEXT } from './i18n';
import { COURSES } from './data/courses';
import { getCardText, getLocalizedText } from './utils/helpers';
import { getCourseIndex } from './utils/courseIndex';
import {
  evaluateSynthesisPair,
  getCraftableUndiscoveredRecipes,
  pickHintIngredient
} from './utils/synthesis';
import {
  computeEffectiveUnlockedIds,
  createEmptyCourseProgress,
  exportAllProgressJson,
  getHighestUnlockedStageIndex,
  loadCourseProgress,
  parseImportedProgressJson,
  saveCourseProgress
} from './utils/progress';
import {
  collectUpcomingReviewTimestamps,
  computeCourseMasterySummary,
  computeWeightedExamScore,
  evaluateCardRecall,
  evaluateExerciseAttempt,
  getComboMultiplier,
  getTodayKey
} from './utils/mastery';
import {
  disableStudyReminders,
  enableStudyReminders,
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
import { TopNavBar, type AppView } from './components/TopNavBar';
import { AtelierView, type SynthesisBanner } from './components/AtelierView';
import { BossRoster } from './components/BossRoster';
import { BossArena } from './components/BossArena';
import { ExerciseLab, type ExerciseAttemptPayload } from './components/ExerciseLab';
import { MasteryDashboard } from './components/MasteryDashboard';
import { TheoremGraph } from './components/TheoremGraph';
import { DiscoveryDrawer } from './components/DiscoveryDrawer';
import { AiTutorDrawer } from './components/AiTutorDrawer';
import { OnboardingGuideModal } from './components/OnboardingGuideModal';
import { UiTourOverlay } from './components/UiTourOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';

export function App() {
  const [activeCourseId, setActiveCourseId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('trivial_active_course');
      if (saved && COURSES.some((c) => c.courseId === saved)) return saved;
    } catch (_e) {}
    return COURSES[0].courseId;
  });

  const course = useMemo(
    () => COURSES.find((c) => c.courseId === activeCourseId) || COURSES[0],
    [activeCourseId]
  );

  const courseIndex = useMemo(() => getCourseIndex(course), [course]);
  const cardMap = courseIndex.cardById;
  const recipeByOutput = courseIndex.recipeByOutput;

  const [progressByCourse, setProgressByCourse] = useState<Record<string, CourseProgressState>>(
    () => {
      const map: Record<string, CourseProgressState> = {};
      COURSES.forEach((c) => {
        const { locale: _loc, ...rest } = loadCourseProgress(c);
        map[c.courseId] = rest;
      });
      return map;
    }
  );
  const progressByCourseRef = useRef(progressByCourse);
  progressByCourseRef.current = progressByCourse;

  const [locale, setLocale] = useState<Locale>(() => {
    const initialCourse = COURSES.find((c) => c.courseId === activeCourseId) || COURSES[0];
    return loadCourseProgress(initialCourse).locale || initialCourse.defaultLocale;
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  // Non-blocking PWA Service Worker update notification (avoids wiping active exams/proofs)
  const [swUpdateReg, setSwUpdateReg] = useState<ServiceWorkerRegistration | null>(null);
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

  const activeProgress =
    progressByCourse[course.courseId] || createEmptyCourseProgress(course, false);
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

  // Rolling animated XP display
  const [displayXp, setDisplayXp] = useState<number>(activeProgress.xp);
  const [xpPopKey, setXpPopKey] = useState<number>(0);
  useEffect(() => {
    const target = activeProgress.xp;
    if (displayXp === target) return;
    if (target > displayXp) setXpPopKey((k) => k + 1);
    const startVal = displayXp;
    const diff = target - startVal;
    const duration = 340;
    const startTime = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const tProg = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - tProg, 3);
      setDisplayXp(Math.round(startVal + diff * eased));
      if (tProg < 1) rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeProgress.xp]);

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

  // '?' opens or closes the Study Guide modal when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === '?' && !isTyping) {
        e.preventDefault();
        setShowGuideModal((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [xpToasts, setXpToasts] = useState<Array<{ text: string; sub?: string; key: number }>>([]);
  const [synthFx, setSynthFx] = useState<'idle' | 'success' | 'fizzle'>('idle');
  const [recentlyUnlockedIds, setRecentlyUnlockedIds] = useState<string[]>([]);
  const [slotA, setSlotA] = useState<string | null>(null);
  const [slotB, setSlotB] = useState<string | null>(null);
  const [banner, setBanner] = useState<SynthesisBanner>({ kind: 'idle' });
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const [resetFiltersNonce, setResetFiltersNonce] = useState<number>(0);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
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
    saveAiTutorConfig(next);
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

  // Selectively persist only courses whose progress changed (plus locale updates)
  const prevSavedRef = useRef<Record<string, CourseProgressState>>({});
  const prevLocaleRef = useRef<Locale>(locale);
  useEffect(() => {
    const localeChanged = prevLocaleRef.current !== locale;
    COURSES.forEach((c) => {
      const p = progressByCourse[c.courseId];
      if (p && (localeChanged || prevSavedRef.current[c.courseId] !== p)) {
        saveCourseProgress(c.courseId, { ...p, locale });
        prevSavedRef.current[c.courseId] = p;
      }
    });
    prevLocaleRef.current = locale;
  }, [progressByCourse, locale]);

  const masterySummary = useMemo(
    () => computeCourseMasterySummary(course, activeProgress),
    [course, activeProgress]
  );

  const t = UI_TEXT[locale] || UI_TEXT.de;

  // Keep PWA home-screen App Badge and IndexedDB SRS schedule synced (debounced) for background checks
  useEffect(() => {
    const { dueNow, upcomingTimestamps } = collectUpcomingReviewTimestamps(
      COURSES,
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
  }, [progressByCourse, reminderConfig, locale, t.studyReminderNotifTitle, t.studyReminderNotifBody]);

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
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const recomputed = computeEffectiveUnlockedIds(course, cur.unlockedIds, nextSandbox);
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            sandboxMode: nextSandbox,
            unlockedIds: recomputed
          }
        };
      });
      setSlotA(null);
      setSlotB(null);
      setHintCardId(null);
      setResetFiltersNonce((n) => n + 1);
      setBanner({ kind: 'idle' });
    },
    [course]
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
        const todayKey = getTodayKey();
        setProgressByCourse((prev) => {
          const cur = prev[course.courseId] || createEmptyCourseProgress(course, sandboxMode);
          const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
          return {
            ...prev,
            [course.courseId]: {
              ...cur,
              unlockedIds: computeEffectiveUnlockedIds(
                course,
                [...cur.unlockedIds, result.cardId],
                cur.sandboxMode
              ),
              xp: cur.xp + 25,
              dailyActivity: {
                ...cur.dailyActivity,
                [todayKey]: { xp: prevDay.xp + 25, solved: prevDay.solved + 1 }
              }
            }
          };
        });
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
    [course, unlockedIds, sandboxMode, allChaptersCleared, pushXpToast, t.newDiscovery, triggerSynthFx]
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
    const ingredient = pickHintIngredient({
      course,
      unlockedSet,
      sandboxMode,
      highestUnlockedStageIndex,
      activeStageIndex,
      slotA
    });
    if (!ingredient) {
      setHintCardId(null);
      setBanner({ kind: 'hint', message: t.allDiscovered, key: Date.now() });
      return;
    }
    playPhaseAdvance();
    setResetFiltersNonce((n) => n + 1);
    setHintCardId(ingredient);
    setBanner({ kind: 'hint', message: t.hintActive, key: Date.now() });
  }, [
    course,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    slotA,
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

  // Global keyboard shortcuts ('H' for hint, 'Escape' to close overlays or clear slots)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.key === 'h' || e.key === 'H') && !isTyping && !e.ctrlKey && !e.metaKey && view === 'atelier') {
        e.preventDefault();
        handleHint();
      } else if ((e.key === 't' || e.key === 'T') && e.altKey && !isTyping) {
        e.preventDefault();
        setAiDrawerOpen((open) => !open);
      } else if (e.key === 'Escape') {
        if (showSettingsMenu || aiDrawerOpen || showResetModal) {
          setShowSettingsMenu(false);
          setAiDrawerOpen(false);
          setShowResetModal(false);
        } else if (!drawerState && (slotA || slotB)) {
          setSlotA(null);
          setSlotB(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, handleHint, showSettingsMenu, aiDrawerOpen, showResetModal, drawerState, slotA, slotB]);

  const handleConfirmReset = () => {
    clearCourseTutorThreads(course.courseId);
    setProgressByCourse((prev) => {
      const curSandbox = prev[course.courseId]?.sandboxMode ?? false;
      return {
        ...prev,
        [course.courseId]: createEmptyCourseProgress(course, curSandbox)
      };
    });
    setSlotA(null);
    setSlotB(null);
    setHintCardId(null);
    setResetFiltersNonce((n) => n + 1);
    setBanner({ kind: 'idle' });
    setActiveBossId(null);
    setShowResetModal(false);
  };

  const handleBossVictory = useCallback(
    (bossId: string) => {
      const existing = progressByCourseRef.current[course.courseId];
      if (existing?.defeatedBossIds.includes(bossId)) return;
      const todayKey = getTodayKey();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        if (cur.defeatedBossIds.includes(bossId)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const nextMap = {
          ...prev,
          [course.courseId]: {
            ...cur,
            defeatedBossIds: [...cur.defeatedBossIds, bossId],
            xp: cur.xp + 150,
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: { xp: prevDay.xp + 150, solved: prevDay.solved + 1 }
            }
          }
        };
        progressByCourseRef.current = nextMap;
        return nextMap;
      });
      pushXpToast('+150 XP', t.bossVictoryTitle);
    },
    [course, pushXpToast, t.bossVictoryTitle]
  );

  const handleRecordExerciseAttempt = useCallback(
    (payload: ExerciseAttemptPayload) => {
      const todayKey = getTodayKey();
      const curSnapshot =
        progressByCourseRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      const outcome = evaluateExerciseAttempt({
        exercise: payload.exercise,
        prevRecord: curSnapshot.exerciseMastery[payload.exercise.id],
        correct: payload.correct,
        hintsUsed: payload.hintsUsed,
        mode: payload.mode,
        confidence: payload.confidence,
        currentCombo: curSnapshot.comboStreak
      });

      const isEffectivelyCorrect = payload.confidence
        ? payload.confidence !== 'again'
        : payload.correct;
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

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const solvedSet = new Set(cur.solvedExerciseIds);
        if (
          outcome.nextLevel === 'familiar' ||
          outcome.nextLevel === 'proficient' ||
          outcome.nextLevel === 'mastered'
        ) {
          solvedSet.add(payload.exercise.id);
        } else {
          solvedSet.delete(payload.exercise.id);
        }
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const nextMap = {
          ...prev,
          [course.courseId]: {
            ...cur,
            solvedExerciseIds: Array.from(solvedSet),
            exerciseMastery: {
              ...cur.exerciseMastery,
              [payload.exercise.id]: outcome.nextRecord
            },
            xp: cur.xp + outcome.xpEarned,
            comboStreak: outcome.nextCombo,
            bestCombo: Math.max(cur.bestCombo, outcome.nextCombo),
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: {
                xp: prevDay.xp + outcome.xpEarned,
                solved: prevDay.solved + (isEffectivelyCorrect ? 1 : 0)
              }
            }
          }
        };
        progressByCourseRef.current = nextMap;
        return nextMap;
      });

      playExerciseResult(isEffectivelyCorrect, outcome.nextCombo);
      if (hitMastered) burstMasteryUp();
      if (toastMsg) {
        pushXpToast(toastMsg.text, toastMsg.sub);
      }
    },
    [course, pushXpToast, t.masteryFamiliar, t.masteryMastered, t.masteryProficient]
  );

  const handleRecordExamBatch = useCallback(
    (
      attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
      mode: 'mock' | 'mastery'
    ) => {
      const todayKey = getTodayKey();
      const curSnapshot =
        progressByCourseRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      let combo = curSnapshot.comboStreak;
      let bestCombo = curSnapshot.bestCombo;
      const nextMastery = { ...curSnapshot.exerciseMastery };
      const solvedSet = new Set(curSnapshot.solvedExerciseIds);
      let totalXp = 0;
      let promotions = 0;
      let newlySolvedCount = 0;
      let correctCount = 0;

      attempts.forEach(({ exercise, correct, alreadyRecorded }) => {
        if (correct) correctCount += 1;
        if (alreadyRecorded) return;
        const outcome = evaluateExerciseAttempt({
          exercise,
          prevRecord: nextMastery[exercise.id],
          correct,
          hintsUsed: 0,
          mode: mode === 'mastery' ? 'mastery' : 'exam',
          currentCombo: combo
        });
        nextMastery[exercise.id] = outcome.nextRecord;
        combo = outcome.nextCombo;
        bestCombo = Math.max(bestCombo, combo);
        totalXp += outcome.xpEarned;
        if (outcome.promoted) promotions += 1;
        if (correct) newlySolvedCount += 1;
        if (
          outcome.nextLevel === 'familiar' ||
          outcome.nextLevel === 'proficient' ||
          outcome.nextLevel === 'mastered'
        ) {
          solvedSet.add(exercise.id);
        } else {
          solvedSet.delete(exercise.id);
        }
      });

      const correctById: Record<string, boolean> = {};
      attempts.forEach(({ exercise, correct }) => {
        correctById[exercise.id] = correct;
      });
      const weighted = computeWeightedExamScore(
        attempts.map((a) => a.exercise),
        correctById
      );

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const mergedSolved = new Set(cur.solvedExerciseIds);
        for (const id of solvedSet) mergedSolved.add(id);
        for (const { exercise, alreadyRecorded } of attempts) {
          if (alreadyRecorded) continue;
          if (!solvedSet.has(exercise.id)) mergedSolved.delete(exercise.id);
        }
        const nextMap = {
          ...prev,
          [course.courseId]: {
            ...cur,
            solvedExerciseIds: Array.from(mergedSolved),
            exerciseMastery: { ...cur.exerciseMastery, ...nextMastery },
            xp: cur.xp + totalXp,
            comboStreak: combo,
            bestCombo: Math.max(cur.bestCombo, bestCombo),
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: {
                xp: prevDay.xp + totalXp,
                solved: prevDay.solved + newlySolvedCount
              }
            },
            examHistory: [
              ...cur.examHistory.slice(-29),
              {
                timestamp: Date.now(),
                mode,
                correct: correctCount,
                total: attempts.length,
                xpEarned: totalXp,
                pointsEarned: weighted.pointsEarned,
                pointsMax: weighted.pointsMax,
                swissGrade: weighted.swissGrade
              }
            ]
          }
        };
        progressByCourseRef.current = nextMap;
        return nextMap;
      });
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
    [course, pushXpToast, t.masteryUpToast]
  );

  const handleUpdateLatestExamHistory = useCallback(
    (questions: PracticeExercise[], correctById: Record<string, boolean>) => {
      const weighted = computeWeightedExamScore(questions, correctById);
      const correctCount = questions.filter((q) => Boolean(correctById[q.id])).length;
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        if (cur.examHistory.length === 0) return prev;
        const nextHistory = [...cur.examHistory];
        const last = nextHistory[nextHistory.length - 1];
        nextHistory[nextHistory.length - 1] = {
          ...last,
          correct: correctCount,
          total: questions.length,
          pointsEarned: weighted.pointsEarned,
          pointsMax: weighted.pointsMax,
          swissGrade: weighted.swissGrade
        };
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            examHistory: nextHistory
          }
        };
      });
    },
    [course]
  );

  const handleRecordCardRecall = useCallback(
    (cardId: string, rating: SelfCheckConfidence) => {
      const todayKey = getTodayKey();
      const curSnapshot =
        progressByCourseRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      const outcome = evaluateCardRecall((curSnapshot.cardRecall || {})[cardId], rating);

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const prevRecall = cur.cardRecall || {};
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const nextMap = {
          ...prev,
          [course.courseId]: {
            ...cur,
            cardRecall: {
              ...prevRecall,
              [cardId]: outcome.nextRecord
            },
            xp: cur.xp + outcome.xpEarned,
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: {
                xp: prevDay.xp + outcome.xpEarned,
                solved: prevDay.solved + (rating === 'again' ? 0 : 1)
              }
            }
          }
        };
        progressByCourseRef.current = nextMap;
        return nextMap;
      });
      playExerciseResult(rating !== 'again', 1);
      if (outcome.xpEarned > 0) {
        pushXpToast(`+${outcome.xpEarned} XP`, t.flashcardsTab);
      }
    },
    [course, pushXpToast, t.flashcardsTab]
  );

  const handleSolveCounterexample = useCallback(
    (key: string, xp: number, label: string) => {
      const curSnapshot =
        progressByCourseRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      if ((curSnapshot.solvedCounterexampleKeys || []).includes(key)) return;
      const todayKey = getTodayKey();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.solvedCounterexampleKeys || [];
        if (existing.includes(key)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            solvedCounterexampleKeys: [...existing, key],
            xp: cur.xp + Math.max(0, xp),
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: {
                xp: prevDay.xp + Math.max(0, xp),
                solved: prevDay.solved + 1
              }
            }
          }
        };
      });
      if (xp > 0) {
        playExerciseResult(true, 2);
        pushXpToast(`+${xp} XP`, label);
      }
    },
    [course, pushXpToast]
  );

  const handleExportProgress = async () => {
    const json = exportAllProgressJson(COURSES, progressByCourse, locale);
    const filename = `trivial-progress-${getTodayKey()}.json`;
    const outcome = await shareOrDownloadJson(filename, json, t.backupSectionTitle);
    setShowSettingsMenu(false);
    if (outcome !== 'cancelled') {
      pushXpToast(t.exportDoneToast);
    }
  };

  const handleImportProgressFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedProgressJson(String(reader.result || ''), COURSES);
      if (parsed) {
        setProgressByCourse((prev) => ({ ...prev, ...parsed.progressByCourse }));
        if (parsed.locale) setLocale(parsed.locale);
        pushXpToast(t.importDoneToast);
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
        courses={COURSES}
        course={course}
        view={view}
        locale={locale}
        t={t}
        craftableNowCount={craftableNowCount}
        dueCount={masterySummary.dueCount}
        solvedExerciseCount={solvedExerciseIds.length}
        defeatedBossCount={defeatedBossIds.length}
        overallMasteryPct={masterySummary.overallPct}
        swissGrade={masterySummary.swissGrade}
        unlockedCollectible={unlockedCollectible}
        totalCollectible={totalCollectible}
        progressPct={progressPct}
        displayXp={displayXp}
        xpPopKey={xpPopKey}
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
      />

      {view === 'atelier' && (
        <ErrorBoundary label="Synthesis Atelier">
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
        <ErrorBoundary label="Knowledge Constellation">
          <main className="flex-1 overflow-y-auto max-w-7xl w-full mx-auto px-3 sm:px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg sm:text-xl font-display font-bold text-slate-100 flex items-center gap-2">
                  <Compass className="w-5 h-5 text-cyan-300" />
                  <span>
                    {t.constellationTab} — {getLocalizedText(course.title, locale)}
                  </span>
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">{t.constellationDragHint}</p>
              </div>
              <div className="text-xs font-mono text-slate-300 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                {unlockedCollectible}/{totalCollectible} {t.unlocked}
              </div>
            </div>
            <TheoremGraph
              course={course}
              cardMap={cardMap}
              unlockedSet={unlockedSet}
              solvedSet={solvedExerciseSet}
              masteryMap={activeProgress.exerciseMastery}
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
              heightClass="h-[calc(100dvh-245px)] min-h-[470px]"
            />
          </main>
        </ErrorBoundary>
      )}

      {view === 'bosses' && activeBoss && (
        <ErrorBoundary label="Boss Arena">
          <main className="flex-1 overflow-y-auto">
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
          </main>
        </ErrorBoundary>
      )}

      {view === 'bosses' && !activeBoss && (
        <ErrorBoundary label="Proof Bosses">
          <BossRoster
            course={course}
            cardMap={cardMap}
            unlockedSet={unlockedSet}
            defeatedSet={defeatedSet}
            locale={locale}
            t={t}
            onSelectBoss={setActiveBossId}
          />
        </ErrorBoundary>
      )}

      {view === 'exercises' && (
        <ErrorBoundary label="Exercise Lab">
          <main className="flex-1">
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
          </main>
        </ErrorBoundary>
      )}

      {view === 'progress' && (
        <ErrorBoundary label="Mastery Dashboard">
          <main className="flex-1 overflow-y-auto">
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
              onLoadIntoAtelier={handleLoadFromConstellation}
              recentlyUnlockedId={recentlyUnlockedIds[0] || null}
              reminderConfig={reminderConfig}
              reminderStatus={reminderStatus}
              onUpdateReminderConfig={(next) => {
                void handleUpdateReminderConfig(next);
              }}
            />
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
        onAskAi={() => {
          setAiActiveExercise(null);
          setAiDrawerOpen(true);
        }}
      />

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

      {/* Stacked Floating XP & Mastery Toasts */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 pointer-events-none">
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

      {/* Non-blocking PWA Update Banner */}
      {swUpdateReg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-xl bg-surface border border-brand/50 px-4 py-2.5 shadow-2xl text-xs sm:text-sm text-ink"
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

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowResetModal(false)}
        >
          <div
            className="animate-pop w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-rose-300">{t.resetConfirmTitle}</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t.resetConfirmBody}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleConfirmReset}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition"
              >
                {t.confirmReset}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
