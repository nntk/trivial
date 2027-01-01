import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CourseData,
  CourseProgressState,
  FlashcardMasteryStage,
  GuidedProofTier,
  Locale,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../types';
import {
  LOCALE_UPDATED_AT_STORAGE_KEY,
  UNKNOWN_COURSES_STORAGE_KEY,
  computeEffectiveUnlockedIds,
  createEmptyCourseProgress,
  loadCourseProgress,
  loadLocaleUpdatedAt,
  loadUnknownCoursesProgress,
  sanitizeCourseProgress,
  sanitizeUnknownCoursesMap,
  saveCourseProgress,
  saveLocaleUpdatedAt,
  saveUnknownCoursesProgress,
  type UnknownCoursesMap
} from '../utils/progress';
import {
  computeWeightedExamScore,
  getTodayKey,
  type AttemptOutcome
} from '../utils/mastery';
import {
  applyCardRecallTransition,
  applyExamBatchTransition,
  applyExerciseAttemptTransition,
  applyMisconceptionTransition,
  type ProgressAttemptInput
} from '../utils/progressMutations';
import { mergeCourseProgress } from '../utils/sync/progressMerge';

function loadInitialCoursesState(
  courses: CourseData[],
  activeCourseId: string
): {
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses: UnknownCoursesMap;
  rawUnknownCourses: UnknownCoursesMap;
  promotedCourseIds: Set<string>;
  initialLocale: Locale;
} {
  const progressByCourse: Record<string, CourseProgressState> = {};
  let initialLocale: Locale = courses[0]?.defaultLocale ?? 'de';
  const knownIds = new Set(courses.map((c) => c.courseId));
  const rawUnknownCourses = loadUnknownCoursesProgress();
  const promotedCourseIds = new Set<string>();

  courses.forEach((c) => {
    let hadDirectEntry: boolean;
    try {
      hadDirectEntry = localStorage.getItem(c.courseId) !== null;
    } catch {
      hadDirectEntry = false;
    }
    const { locale, ...rest } = loadCourseProgress(c);
    progressByCourse[c.courseId] = rest;
    if (!hadDirectEntry && Object.prototype.hasOwnProperty.call(rawUnknownCourses, c.courseId)) {
      promotedCourseIds.add(c.courseId);
    }
    if (c.courseId === activeCourseId && locale) {
      initialLocale = locale;
    }
  });
  const unknownCourses = sanitizeUnknownCoursesMap(rawUnknownCourses, knownIds);
  return { progressByCourse, unknownCourses, rawUnknownCourses, promotedCourseIds, initialLocale };
}

/**
 * Manages persisted per-course progress, locale synchronization, multi-tab storage sync,
 * and pure React StrictMode-safe state transitions.
 */
export function useCourseProgress(
  courses: CourseData[],
  activeCourseId: string,
  course: CourseData,
  onStorageError?: () => void,
  detailsReady: boolean = true
) {
  const [initialState] = useState(() => loadInitialCoursesState(courses, activeCourseId));
  const [progressByCourse, setProgressByCourse] = useState<Record<string, CourseProgressState>>(
    initialState.progressByCourse
  );
  const [unknownCourses, setUnknownCourses] = useState<UnknownCoursesMap>(
    initialState.unknownCourses
  );
  const [locale, setLocaleState] = useState<Locale>(initialState.initialLocale);
  const [localeUpdatedAt, setLocaleUpdatedAt] = useState<number>(() => loadLocaleUpdatedAt());

  // Kept in sync on render and synchronously across batched transitions (never mutated inside React updaters)
  const progressRef = useRef(progressByCourse);
  progressRef.current = progressByCourse;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const localeUpdatedAtRef = useRef(localeUpdatedAt);
  localeUpdatedAtRef.current = localeUpdatedAt;

  const setLocale = useCallback((nextLocale: Locale) => {
    if (localeRef.current === nextLocale) return;
    const now = Date.now();
    localeRef.current = nextLocale;
    localeUpdatedAtRef.current = now;
    setLocaleState(nextLocale);
    setLocaleUpdatedAt(now);
    saveLocaleUpdatedAt(now);
  }, []);

  // Exclude promoted courses from initial prevSavedRef so their first save writes to localStorage[courseId]
  // BEFORE they are pruned from trivial_unknown_courses_v1 (React StrictMode & reload safe).
  const prevSavedRef = useRef<Record<string, CourseProgressState>>(
    Object.fromEntries(
      Object.entries(initialState.progressByCourse).filter(
        ([cid]) => !initialState.promotedCourseIds.has(cid)
      )
    )
  );
  const prevSavedUnknownRef = useRef<UnknownCoursesMap>(initialState.rawUnknownCourses);
  const prevLocaleRef = useRef<Locale>(initialState.initialLocale);
  const storageErrorReportedRef = useRef<boolean>(false);
  const onStorageErrorRef = useRef(onStorageError);
  onStorageErrorRef.current = onStorageError;
  const postDetailsSanitizedRef = useRef<boolean>(false);

  // One-time re-sanitization after lazy course details finish loading so retired/invalid
  // exercise, boss, or counterexample IDs skipped at boot are pruned cleanly.
  useEffect(() => {
    if (!detailsReady || postDetailsSanitizedRef.current) return;
    postDetailsSanitizedRef.current = true;
    setProgressByCourse((prev) => {
      let changed = false;
      const next: Record<string, CourseProgressState> = { ...prev };
      for (const c of courses) {
        const cur = prev[c.courseId];
        if (!cur) continue;
        const { locale: _loc, ...sanitized } = sanitizeCourseProgress(c, cur);
        if (JSON.stringify(sanitized) !== JSON.stringify(cur)) {
          next[c.courseId] = sanitized;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [detailsReady, courses]);

  useEffect(() => {
    const localeChanged = prevLocaleRef.current !== locale;
    let failedAny = false;
    courses.forEach((c) => {
      const p = progressByCourse[c.courseId];
      if (p && (localeChanged || prevSavedRef.current[c.courseId] !== p)) {
        const ok = saveCourseProgress(c.courseId, { ...p, locale });
        if (ok) {
          prevSavedRef.current[c.courseId] = p;
        } else {
          failedAny = true;
        }
      }
    });
    if (!failedAny && prevSavedUnknownRef.current !== unknownCourses) {
      const ok = saveUnknownCoursesProgress(unknownCourses);
      if (ok) {
        prevSavedUnknownRef.current = unknownCourses;
      } else {
        failedAny = true;
      }
    }
    if (!failedAny) {
      prevLocaleRef.current = locale;
      storageErrorReportedRef.current = false;
    } else if (!storageErrorReportedRef.current) {
      storageErrorReportedRef.current = true;
      onStorageErrorRef.current?.();
    }
  }, [courses, progressByCourse, unknownCourses, locale]);

  // Multi-tab localStorage sync: adopt updates written by sibling tabs without clobbering
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const courseById = new Map(courses.map((c) => [c.courseId, c]));
    const knownIds = new Set(courses.map((c) => c.courseId));
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea && e.storageArea !== window.localStorage) return;
      if (e.key === null) {
        // localStorage.clear() in another tab
        const reloaded = loadInitialCoursesState(courses, activeCourseId);
        prevSavedRef.current = { ...reloaded.progressByCourse };
        prevSavedUnknownRef.current = reloaded.unknownCourses;
        prevLocaleRef.current = reloaded.initialLocale;
        progressRef.current = reloaded.progressByCourse;
        localeRef.current = reloaded.initialLocale;
        setProgressByCourse(reloaded.progressByCourse);
        setUnknownCourses(reloaded.unknownCourses);
        setLocaleState(reloaded.initialLocale);
        setLocaleUpdatedAt(loadLocaleUpdatedAt());
        return;
      }
      if (e.key === LOCALE_UPDATED_AT_STORAGE_KEY) {
        const nextTs = loadLocaleUpdatedAt();
        localeUpdatedAtRef.current = nextTs;
        setLocaleUpdatedAt(nextTs);
        return;
      }
      if (e.key === UNKNOWN_COURSES_STORAGE_KEY) {
        const reloadedUnknown = sanitizeUnknownCoursesMap(loadUnknownCoursesProgress(), knownIds);
        prevSavedUnknownRef.current = reloadedUnknown;
        setUnknownCourses(reloadedUnknown);
        return;
      }
      const matched = courseById.get(e.key);
      if (!matched) return;
      const { locale: nextLoc, ...rest } = loadCourseProgress(matched);
      const curLocal = progressRef.current[matched.courseId];
      const merged = curLocal ? mergeCourseProgress(matched, curLocal, rest) : rest;
      // Reuse the exact merged object in state and prevSavedRef when it matches incoming storage
      // so sibling tabs never bounce redundant writes back to localStorage.
      if (JSON.stringify(merged) === JSON.stringify(rest)) {
        prevSavedRef.current[matched.courseId] = merged;
      }
      progressRef.current = { ...progressRef.current, [matched.courseId]: merged };
      setProgressByCourse((prev) => ({ ...prev, [matched.courseId]: merged }));
      const incomingLocaleTs = loadLocaleUpdatedAt();
      if (
        nextLoc &&
        (matched.courseId === activeCourseId || incomingLocaleTs > localeUpdatedAtRef.current)
      ) {
        if (incomingLocaleTs > localeUpdatedAtRef.current) {
          localeUpdatedAtRef.current = incomingLocaleTs;
          setLocaleUpdatedAt(incomingLocaleTs);
        }
        prevLocaleRef.current = nextLoc;
        localeRef.current = nextLoc;
        setLocaleState(nextLoc);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [courses, activeCourseId]);

  const activeProgress =
    progressByCourse[course.courseId] || createEmptyCourseProgress(course, false);

  const toggleSandboxMode = useCallback(
    (nextSandbox: boolean) => {
      const now = Date.now();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const recomputed = computeEffectiveUnlockedIds(course, cur.unlockedIds, nextSandbox);
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            sandboxMode: nextSandbox,
            unlockedIds: recomputed,
            updatedAt: now
          }
        };
      });
    },
    [course]
  );

  const recordDiscovery = useCallback(
    (cardId: string, fallbackSandbox: boolean) => {
      const now = Date.now();
      const todayKey = getTodayKey(now);
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, fallbackSandbox);
        if (cur.unlockedIds.includes(cardId)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            unlockedIds: computeEffectiveUnlockedIds(
              course,
              [...cur.unlockedIds, cardId],
              cur.sandboxMode
            ),
            xp: cur.xp + 25,
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: { xp: prevDay.xp + 25, solved: prevDay.solved + 1 }
            },
            updatedAt: now
          }
        };
      });
    },
    [course]
  );

  const resetActiveCourse = useCallback(() => {
    const now = Date.now();
    setProgressByCourse((prev) => {
      const prevState = prev[course.courseId];
      const curSandbox = prevState?.sandboxMode ?? false;
      const nextResetAt = Math.max(now, (prevState?.resetAt ?? 0) + 1);
      const nextUpdatedAt = Math.max(nextResetAt, (prevState?.updatedAt ?? 0) + 1);
      const empty = createEmptyCourseProgress(course, curSandbox);
      return {
        ...prev,
        [course.courseId]: {
          ...empty,
          updatedAt: nextUpdatedAt,
          resetAt: nextResetAt
        }
      };
    });
  }, [course]);

  const recordBossVictory = useCallback(
    (bossId: string): boolean => {
      const existing =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      if (existing.defeatedBossIds.includes(bossId)) return false;
      const now = Date.now();
      const todayKey = getTodayKey(now);
      const prevDaySnap = existing.dailyActivity[todayKey] || { xp: 0, solved: 0 };
      const previewState: CourseProgressState = {
        ...existing,
        defeatedBossIds: [...existing.defeatedBossIds, bossId],
        xp: existing.xp + 150,
        dailyActivity: {
          ...existing.dailyActivity,
          [todayKey]: { xp: prevDaySnap.xp + 150, solved: prevDaySnap.solved + 1 }
        },
        updatedAt: now
      };
      progressRef.current = { ...progressRef.current, [course.courseId]: previewState };

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        if (cur.defeatedBossIds.includes(bossId)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            defeatedBossIds: [...cur.defeatedBossIds, bossId],
            xp: cur.xp + 150,
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: { xp: prevDay.xp + 150, solved: prevDay.solved + 1 }
            },
            updatedAt: now
          }
        };
      });
      return true;
    },
    [course]
  );

  const recordExerciseAttempt = useCallback(
    (payload: ProgressAttemptInput): { outcome: AttemptOutcome; isEffectivelyCorrect: boolean } => {
      const now = Date.now();
      const todayKey = getTodayKey(now);
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      const preview = applyExerciseAttemptTransition(curSnapshot, payload, todayKey, now);
      progressRef.current = { ...progressRef.current, [course.courseId]: preview.nextState };

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const { nextState } = applyExerciseAttemptTransition(cur, payload, todayKey, now);
        return {
          ...prev,
          [course.courseId]: nextState
        };
      });

      return { outcome: preview.outcome, isEffectivelyCorrect: preview.isEffectivelyCorrect };
    },
    [course]
  );

  const recordExamBatch = useCallback(
    (
      attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
      mode: 'mock' | 'mastery',
      preRecordedXp: number = 0
    ): { totalXp: number; promotions: number } => {
      const now = Date.now();
      const todayKey = getTodayKey(now);
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      const preview = applyExamBatchTransition(
        curSnapshot,
        attempts,
        mode,
        todayKey,
        now,
        preRecordedXp
      );
      progressRef.current = { ...progressRef.current, [course.courseId]: preview.nextState };

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const { nextState } = applyExamBatchTransition(
          cur,
          attempts,
          mode,
          todayKey,
          now,
          preRecordedXp
        );
        return {
          ...prev,
          [course.courseId]: nextState
        };
      });

      return { totalXp: preview.totalXp, promotions: preview.promotions };
    },
    [course]
  );

  const updateLatestExamHistory = useCallback(
    (
      questions: PracticeExercise[],
      correctById: Record<string, boolean>,
      extraXp: number = 0
    ) => {
      const now = Date.now();
      const weighted = computeWeightedExamScore(questions, correctById);
      const correctCount = questions.filter((q) => Boolean(correctById[q.id])).length;
      const xpAdd = Math.max(0, Math.floor(extraXp));
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        if (cur.examHistory.length === 0) return prev;
        const nextHistory = [...cur.examHistory];
        const last = nextHistory[nextHistory.length - 1];
        nextHistory[nextHistory.length - 1] = {
          ...last,
          correct: correctCount,
          total: questions.length,
          xpEarned: last.xpEarned + xpAdd,
          pointsEarned: weighted.pointsEarned,
          pointsMax: weighted.pointsMax,
          swissGrade: weighted.swissGrade
        };
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            examHistory: nextHistory,
            updatedAt: now
          }
        };
      });
    },
    [course]
  );

  const recordCardRecall = useCallback(
    (cardId: string, rating: SelfCheckConfidence): { xpEarned: number } => {
      const now = Date.now();
      const todayKey = getTodayKey(now);
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      const preview = applyCardRecallTransition(curSnapshot, cardId, rating, todayKey, now);
      progressRef.current = { ...progressRef.current, [course.courseId]: preview.nextState };

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const { nextState } = applyCardRecallTransition(cur, cardId, rating, todayKey, now);
        return {
          ...prev,
          [course.courseId]: nextState
        };
      });

      return { xpEarned: preview.xpEarned };
    },
    [course]
  );

  const recordCounterexampleSolved = useCallback(
    (key: string, xp: number): boolean => {
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      if ((curSnapshot.solvedCounterexampleKeys || []).includes(key)) return false;
      const now = Date.now();
      const todayKey = getTodayKey(now);
      const gain = Math.max(0, xp);
      const prevDaySnap = curSnapshot.dailyActivity[todayKey] || { xp: 0, solved: 0 };
      const previewState: CourseProgressState = {
        ...curSnapshot,
        solvedCounterexampleKeys: [...(curSnapshot.solvedCounterexampleKeys || []), key],
        xp: curSnapshot.xp + gain,
        dailyActivity: {
          ...curSnapshot.dailyActivity,
          [todayKey]: { xp: prevDaySnap.xp + gain, solved: prevDaySnap.solved + 1 }
        },
        updatedAt: now
      };
      progressRef.current = { ...progressRef.current, [course.courseId]: previewState };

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
            xp: cur.xp + gain,
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: {
                xp: prevDay.xp + gain,
                solved: prevDay.solved + 1
              }
            },
            updatedAt: now
          }
        };
      });
      return true;
    },
    [course]
  );

  const recordMisconception = useCallback(
    (tag: MisconceptionTag, sourceId: string) => {
      const now = Date.now();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        return {
          ...prev,
          [course.courseId]: applyMisconceptionTransition(cur, tag, sourceId, now)
        };
      });
    },
    [course]
  );

  const advanceGuidedTier = useCallback(
    (exerciseId: string, tier: GuidedProofTier) => {
      const now = Date.now();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.guidedTierByExercise || {};
        if (existing[exerciseId] === tier) return prev;
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            guidedTierByExercise: {
              ...existing,
              [exerciseId]: tier
            },
            updatedAt: now
          }
        };
      });
    },
    [course]
  );

  const setFlashcardStage = useCallback(
    (cardId: string, stage: FlashcardMasteryStage) => {
      const now = Date.now();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.flashcardStageByCard || {};
        if (existing[cardId] === stage) return prev;
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            flashcardStageByCard: {
              ...existing,
              [cardId]: stage
            },
            updatedAt: now
          }
        };
      });
    },
    [course]
  );

  const completeVisualChallenge = useCallback(
    (challengeKey: string, xpReward: number = 20): boolean => {
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      if ((curSnapshot.completedVisualChallenges || []).includes(challengeKey)) return false;
      const now = Date.now();
      const todayKey = getTodayKey(now);
      const gain = Math.max(0, Math.floor(xpReward));
      const prevDaySnap = curSnapshot.dailyActivity[todayKey] || { xp: 0, solved: 0 };
      const previewState: CourseProgressState = {
        ...curSnapshot,
        completedVisualChallenges: [...(curSnapshot.completedVisualChallenges || []), challengeKey],
        xp: curSnapshot.xp + gain,
        dailyActivity: {
          ...curSnapshot.dailyActivity,
          [todayKey]: { xp: prevDaySnap.xp + gain, solved: prevDaySnap.solved + 1 }
        },
        updatedAt: now
      };
      progressRef.current = { ...progressRef.current, [course.courseId]: previewState };

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.completedVisualChallenges || [];
        if (existing.includes(challengeKey)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            completedVisualChallenges: [...existing, challengeKey],
            xp: cur.xp + gain,
            dailyActivity: {
              ...cur.dailyActivity,
              [todayKey]: {
                xp: prevDay.xp + gain,
                solved: prevDay.solved + 1
              }
            },
            updatedAt: now
          }
        };
      });
      return true;
    },
    [course]
  );

  const markCounterexampleMissed = useCallback(
    (key: string, tag: MisconceptionTag = 'missing_hypothesis', sourceId?: string) => {
      const now = Date.now();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existingMissed = cur.missedCounterexampleKeys || [];
        const nextMissed = existingMissed.includes(key)
          ? existingMissed
          : [...existingMissed, key];
        const withLog = applyMisconceptionTransition(cur, tag, sourceId || key, now);
        return {
          ...prev,
          [course.courseId]: {
            ...withLog,
            missedCounterexampleKeys: nextMissed
          }
        };
      });
    },
    [course]
  );

  const setSemesterWeek = useCallback(
    (week: number | null) => {
      const normalized =
        typeof week === 'number' && Number.isInteger(week) && week >= 1 && week <= 14 ? week : null;
      const now = Date.now();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        if ((cur.semesterWeek ?? null) === normalized) return prev;
        return {
          ...prev,
          [course.courseId]: { ...cur, semesterWeek: normalized, updatedAt: now }
        };
      });
    },
    [course]
  );

  const importProgress = useCallback(
    (
      imported: Record<string, CourseProgressState>,
      nextLocale?: Locale,
      nextLocaleUpdatedAt?: number,
      nextUnknownCourses?: UnknownCoursesMap
    ) => {
      setProgressByCourse((prev) => ({ ...prev, ...imported }));
      if (nextUnknownCourses !== undefined) {
        const knownIds = new Set(courses.map((c) => c.courseId));
        setUnknownCourses(sanitizeUnknownCoursesMap(nextUnknownCourses, knownIds));
      }
      if (nextLocale) {
        localeRef.current = nextLocale;
        setLocaleState(nextLocale);
        if (typeof nextLocaleUpdatedAt === 'number' && nextLocaleUpdatedAt > 0) {
          setLocaleUpdatedAt(nextLocaleUpdatedAt);
          saveLocaleUpdatedAt(nextLocaleUpdatedAt);
        }
      }
    },
    [courses]
  );

  return {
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
  };
}
