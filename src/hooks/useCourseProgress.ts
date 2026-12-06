import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CourseData,
  CourseProgressState,
  ExerciseMasteryRecord,
  Locale,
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
 * Manages persisted per-course progress, locale synchronization, and pure React StrictMode-safe
 * state transitions (no ref mutations inside React state updaters, no redundant mount writes).
 */
export function useCourseProgress(courses: CourseData[], activeCourseId: string, course: CourseData) {
  const [initialState] = useState(() => loadInitialCoursesState(courses, activeCourseId));
  const [progressByCourse, setProgressByCourse] = useState<Record<string, CourseProgressState>>(
    initialState.progressByCourse
  );
  const [locale, setLocale] = useState<Locale>(initialState.initialLocale);

  // Kept in sync during render (never mutated inside state updaters) for outcome calculation
  const progressRef = useRef(progressByCourse);
  progressRef.current = progressByCourse;

  // Initialize prevSavedRef with the loaded map so initial mount does not rewrite untouched courses
  const prevSavedRef = useRef<Record<string, CourseProgressState>>(initialState.progressByCourse);
  const prevLocaleRef = useRef<Locale>(initialState.initialLocale);

  useEffect(() => {
    const localeChanged = prevLocaleRef.current !== locale;
    courses.forEach((c) => {
      const p = progressByCourse[c.courseId];
      if (p && (localeChanged || prevSavedRef.current[c.courseId] !== p)) {
        saveCourseProgress(c.courseId, { ...p, locale });
        prevSavedRef.current[c.courseId] = p;
      }
    });
    prevLocaleRef.current = locale;
  }, [courses, progressByCourse, locale]);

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
      const todayKey = getTodayKey();
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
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
        return {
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
      });

      return { outcome, isEffectivelyCorrect };
    },
    [course]
  );

  const recordExamBatch = useCallback(
    (
      attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
      mode: 'mock' | 'mastery'
    ): { totalXp: number; promotions: number } => {
      const todayKey = getTodayKey();
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      let combo = curSnapshot.comboStreak;
      let bestCombo = curSnapshot.bestCombo;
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
        const prevRec = updatedMastery[exercise.id] ?? curSnapshot.exerciseMastery[exercise.id];
        const outcome = evaluateExerciseAttempt({
          exercise,
          prevRecord: prevRec,
          correct,
          hintsUsed: 0,
          mode: mode === 'mastery' ? 'mastery' : 'exam',
          currentCombo: combo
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

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        const mergedSolved = new Set(cur.solvedExerciseIds);
        for (const id of solvedDeltaAdd) mergedSolved.add(id);
        for (const id of solvedDeltaRemove) mergedSolved.delete(id);
        return {
          ...prev,
          [course.courseId]: {
            ...cur,
            solvedExerciseIds: Array.from(mergedSolved),
            // Merge ONLY updated exercises so concurrent mastery updates are never overwritten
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
      });

      return { totalXp, promotions };
    },
    [course]
  );

  const updateLatestExamHistory = useCallback(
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

  const recordCardRecall = useCallback(
    (cardId: string, rating: SelfCheckConfidence): { xpEarned: number } => {
      const todayKey = getTodayKey();
      const curSnapshot =
        progressRef.current[course.courseId] || createEmptyCourseProgress(course, false);
      const outcome = evaluateCardRecall((curSnapshot.cardRecall || {})[cardId], rating);

      setProgressByCourse((prev) => {
        const cur = prev[course.courseId] || createEmptyCourseProgress(course, false);
        const prevRecall = cur.cardRecall || {};
        const prevDay = cur.dailyActivity[todayKey] || { xp: 0, solved: 0 };
        return {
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
      });

      return { xpEarned: outcome.xpEarned };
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
    importProgress
  };
}
