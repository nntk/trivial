import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CourseData,
  CourseProgressState,
  ExerciseMasteryRecord,
  FlashcardMasteryStage,
  GuidedProofTier,
  Locale,
  MisconceptionRecord,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../types';
import {
  computeEffectiveUnlockedIds,
  createEmptyCourseProgress,
  loadCourseProgress,
  saveCourseProgress
} from '../utils/progress';
import {
  computeWeightedExamScore,
  evaluateCardRecall,
  evaluateExerciseAttempt,
  getTodayKey,
  type AttemptOutcome
} from '../utils/mastery';
import type { ExerciseAttemptPayload } from '../components/ExerciseLab';

function loadInitialCoursesState(
  courses: CourseData[],
  activeCourseId: string
): { progressByCourse: Record<string, CourseProgressState>; initialLocale: Locale } {
  const progressByCourse: Record<string, CourseProgressState> = {};
  let initialLocale: Locale = courses[0]?.defaultLocale ?? 'de';
  courses.forEach((c) => {
    const { locale, ...rest } = loadCourseProgress(c);
    progressByCourse[c.courseId] = rest;
    if (c.courseId === activeCourseId && locale) {
      initialLocale = locale;
    }
  });
  return { progressByCourse, initialLocale };
}

/**
 * Pure transition helper for a single exercise attempt so batched calls never clobber each other
 * and React StrictMode updaters remain side-effect free.
 */
function applyExerciseAttemptTransition(
  cur: CourseProgressState,
  payload: ExerciseAttemptPayload,
  todayKey: string,
  now: number
): { nextState: CourseProgressState; outcome: AttemptOutcome; isEffectivelyCorrect: boolean } {
  const outcome = evaluateExerciseAttempt({
    exercise: payload.exercise,
    prevRecord: cur.exerciseMastery[payload.exercise.id],
    correct: payload.correct,
    hintsUsed: payload.hintsUsed,
    mode: payload.mode,
    confidence: payload.confidence,
    currentCombo: cur.comboStreak,
    now
  });
  const isEffectivelyCorrect = payload.confidence ? payload.confidence !== 'again' : payload.correct;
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
  const nextState: CourseProgressState = {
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
  };
  return { nextState, outcome, isEffectivelyCorrect };
}

function applyExamBatchTransition(
  cur: CourseProgressState,
  attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
  mode: 'mock' | 'mastery',
  todayKey: string,
  now: number,
  preRecordedXp: number = 0
): { nextState: CourseProgressState; totalXp: number; promotions: number } {
  let combo = cur.comboStreak;
  let bestCombo = cur.bestCombo;
  const updatedMastery: Record<string, ExerciseMasteryRecord> = {};
  const solvedDeltaAdd = new Set<string>();
  const solvedDeltaRemove = new Set<string>();
  let totalXp = 0;
  let promotions = 0;
  let newlySolvedCount = 0;
  let correctCount = 0;

  attempts.forEach(({ exercise, correct, alreadyRecorded }) => {
    if (correct) correctCount += 1;
    if (alreadyRecorded) return;
    const prevRec = updatedMastery[exercise.id] ?? cur.exerciseMastery[exercise.id];
    const outcome = evaluateExerciseAttempt({
      exercise,
      prevRecord: prevRec,
      correct,
      hintsUsed: 0,
      mode: mode === 'mastery' ? 'mastery' : 'exam',
      currentCombo: combo,
      now
    });
    updatedMastery[exercise.id] = outcome.nextRecord;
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
      solvedDeltaAdd.add(exercise.id);
      solvedDeltaRemove.delete(exercise.id);
    } else {
      solvedDeltaRemove.add(exercise.id);
      solvedDeltaAdd.delete(exercise.id);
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

  const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
  const mergedSolved = new Set(cur.solvedExerciseIds);
  for (const id of solvedDeltaAdd) mergedSolved.add(id);
  for (const id of solvedDeltaRemove) mergedSolved.delete(id);

  const nextState: CourseProgressState = {
    ...cur,
    solvedExerciseIds: Array.from(mergedSolved),
    exerciseMastery: { ...cur.exerciseMastery, ...updatedMastery },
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
        timestamp: now,
        mode,
        correct: correctCount,
        total: attempts.length,
        xpEarned: totalXp + Math.max(0, Math.floor(preRecordedXp)),
        pointsEarned: weighted.pointsEarned,
        pointsMax: weighted.pointsMax,
        swissGrade: weighted.swissGrade
      }
    ]
  };
  return { nextState, totalXp, promotions };
}

function applyCardRecallTransition(
  cur: CourseProgressState,
  cardId: string,
  rating: SelfCheckConfidence,
  todayKey: string,
  now: number
): { nextState: CourseProgressState; xpEarned: number } {
  const prevRecall = cur.cardRecall || {};
  const outcome = evaluateCardRecall(prevRecall[cardId], rating, now);
  const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
  const nextState: CourseProgressState = {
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
  };
  return { nextState, xpEarned: outcome.xpEarned };
}

/**
 * Manages persisted per-course progress, locale synchronization, multi-tab storage sync,
 * and pure React StrictMode-safe state transitions.
 */
export function useCourseProgress(
  courses: CourseData[],
  activeCourseId: string,
  course: CourseData,
  onStorageError?: () => void
) {
  const [initialState] = useState(() => loadInitialCoursesState(courses, activeCourseId));
  const [progressByCourse, setProgressByCourse] = useState<Record<string, CourseProgressState>>(
    initialState.progressByCourse
  );
  const [locale, setLocale] = useState<Locale>(initialState.initialLocale);

  // Kept in sync on render and synchronously across batched transitions (never mutated inside React updaters)
  const progressRef = useRef(progressByCourse);
  progressRef.current = progressByCourse;

  // Initialize prevSavedRef with the loaded map so initial mount does not rewrite untouched courses
  const prevSavedRef = useRef<Record<string, CourseProgressState>>(initialState.progressByCourse);
  const prevLocaleRef = useRef<Locale>(initialState.initialLocale);
  const storageErrorReportedRef = useRef<boolean>(false);
  const onStorageErrorRef = useRef(onStorageError);
  onStorageErrorRef.current = onStorageError;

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
    prevLocaleRef.current = locale;
    if (failedAny) {
      if (!storageErrorReportedRef.current) {
        storageErrorReportedRef.current = true;
        onStorageErrorRef.current?.();
      }
    } else {
      storageErrorReportedRef.current = false;
    }
  }, [courses, progressByCourse, locale]);

  // Multi-tab localStorage sync: adopt updates written by sibling tabs without clobbering
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const courseById = new Map(courses.map((c) => [c.courseId, c]));
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea && e.storageArea !== window.localStorage) return;
      if (e.key === null) {
        // localStorage.clear() in another tab
        const reloaded = loadInitialCoursesState(courses, activeCourseId);
        prevSavedRef.current = { ...reloaded.progressByCourse };
        prevLocaleRef.current = reloaded.initialLocale;
        progressRef.current = reloaded.progressByCourse;
        setProgressByCourse(reloaded.progressByCourse);
        setLocale(reloaded.initialLocale);
        return;
      }
      const matched = courseById.get(e.key);
      if (!matched) return;
      const { locale: nextLoc, ...rest } = loadCourseProgress(matched);
      prevSavedRef.current[matched.courseId] = rest;
      setProgressByCourse((prev) => {
        const next = { ...prev, [matched.courseId]: rest };
        progressRef.current = next;
        return next;
      });
      if (matched.courseId === activeCourseId && nextLoc) {
        prevLocaleRef.current = nextLoc;
        setLocale(nextLoc);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [courses, activeCourseId]);

  const activeProgress =
    progressByCourse[course.courseId] || createEmptyCourseProgress(course, false);

  const toggleSandboxMode = useCallback(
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
    },
    [course]
  );

  const recordDiscovery = useCallback(
    (cardId: string, fallbackSandbox: boolean) => {
      const todayKey = getTodayKey();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, fallbackSandbox);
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
            }
          }
        };
      });
    },
    [course]
  );

  const resetActiveCourse = useCallback(() => {
    setProgressByCourse((prev) => {
      const curSandbox = prev[course.courseId]?.sandboxMode ?? false;
      return {
        ...prev,
        [course.courseId]: createEmptyCourseProgress(course, curSandbox)
      };
    });
  }, [course]);

  const recordBossVictory = useCallback(
    (bossId: string): boolean => {
      const existing = progressRef.current[course.courseId];
      if (existing?.defeatedBossIds.includes(bossId)) return false;
      const todayKey = getTodayKey();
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
            }
          }
        };
      });
      return true;
    },
    [course]
  );

  const recordExerciseAttempt = useCallback(
    (payload: ExerciseAttemptPayload): { outcome: AttemptOutcome; isEffectivelyCorrect: boolean } => {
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
            examHistory: nextHistory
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
      const todayKey = getTodayKey();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.solvedCounterexampleKeys || [];
        if (existing.includes(key)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const gain = Math.max(0, xp);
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
            }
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
        const log = cur.misconceptionLog || {};
        const existing: MisconceptionRecord = log[tag] || {
          count: 0,
          lastSeenAt: now,
          recentSourceIds: []
        };
        const nextSources = [
          sourceId,
          ...existing.recentSourceIds.filter((id) => id !== sourceId)
        ].slice(0, 8);
        const nextState: CourseProgressState = {
          ...cur,
          misconceptionLog: {
            ...log,
            [tag]: {
              count: existing.count + 1,
              lastSeenAt: now,
              recentSourceIds: nextSources
            }
          }
        };
        progressRef.current = { ...progressRef.current, [course.courseId]: nextState };
        return { ...prev, [course.courseId]: nextState };
      });
    },
    [course]
  );

  const advanceGuidedTier = useCallback(
    (exerciseId: string, tier: GuidedProofTier) => {
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.guidedTierByExercise || {};
        if (existing[exerciseId] === tier) return prev;
        const nextState: CourseProgressState = {
          ...cur,
          guidedTierByExercise: {
            ...existing,
            [exerciseId]: tier
          }
        };
        progressRef.current = { ...progressRef.current, [course.courseId]: nextState };
        return { ...prev, [course.courseId]: nextState };
      });
    },
    [course]
  );

  const setFlashcardStage = useCallback(
    (cardId: string, stage: FlashcardMasteryStage) => {
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.flashcardStageByCard || {};
        if (existing[cardId] === stage) return prev;
        const nextState: CourseProgressState = {
          ...cur,
          flashcardStageByCard: {
            ...existing,
            [cardId]: stage
          }
        };
        progressRef.current = { ...progressRef.current, [course.courseId]: nextState };
        return { ...prev, [course.courseId]: nextState };
      });
    },
    [course]
  );

  const completeVisualChallenge = useCallback(
    (challengeKey: string, xpReward: number = 20): boolean => {
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      if ((curSnapshot.completedVisualChallenges || []).includes(challengeKey)) return false;
      const todayKey = getTodayKey();
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const existing = cur.completedVisualChallenges || [];
        if (existing.includes(challengeKey)) return prev;
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const gain = Math.max(0, Math.floor(xpReward));
        const nextState: CourseProgressState = {
          ...cur,
          completedVisualChallenges: [...existing, challengeKey],
          xp: cur.xp + gain,
          dailyActivity: {
            ...cur.dailyActivity,
            [todayKey]: {
              xp: prevDay.xp + gain,
              solved: prevDay.solved + 1
            }
          }
        };
        progressRef.current = { ...progressRef.current, [course.courseId]: nextState };
        return { ...prev, [course.courseId]: nextState };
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
        const log = cur.misconceptionLog || {};
        const prevRec: MisconceptionRecord = log[tag] || {
          count: 0,
          lastSeenAt: now,
          recentSourceIds: []
        };
        const src = sourceId || key;
        const nextSources = [src, ...prevRec.recentSourceIds.filter((id) => id !== src)].slice(
          0,
          8
        );
        const nextState: CourseProgressState = {
          ...cur,
          missedCounterexampleKeys: nextMissed,
          misconceptionLog: {
            ...log,
            [tag]: {
              count: prevRec.count + 1,
              lastSeenAt: now,
              recentSourceIds: nextSources
            }
          }
        };
        progressRef.current = { ...progressRef.current, [course.courseId]: nextState };
        return { ...prev, [course.courseId]: nextState };
      });
    },
    [course]
  );

  const setSemesterWeek = useCallback(
    (week: number | null) => {
      const normalized =
        typeof week === 'number' && Number.isInteger(week) && week >= 1 && week <= 14 ? week : null;
      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        if ((cur.semesterWeek ?? null) === normalized) return prev;
        const nextState: CourseProgressState = { ...cur, semesterWeek: normalized };
        progressRef.current = { ...progressRef.current, [course.courseId]: nextState };
        return { ...prev, [course.courseId]: nextState };
      });
    },
    [course]
  );

  const importProgress = useCallback(
    (imported: Record<string, CourseProgressState>, nextLocale?: Locale) => {
      setProgressByCourse((prev) => ({ ...prev, ...imported }));
      if (nextLocale) setLocale(nextLocale);
    },
    []
  );

  return {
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
  };
}
