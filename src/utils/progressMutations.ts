import type {
  CourseProgressState,
  ExerciseMasteryRecord,
  GuidedProofTier,
  MisconceptionRecord,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../types';
import {
  computeWeightedExamScore,
  evaluateCardRecall,
  evaluateExerciseAttempt,
  type AttemptOutcome
} from './mastery';

export interface ProgressAttemptInput {
  exercise: PracticeExercise;
  correct: boolean;
  hintsUsed: number;
  mode: 'practice' | 'exam' | 'mastery';
  confidence?: SelfCheckConfidence;
  guidedTier?: GuidedProofTier;
  effortBypassed?: boolean;
  misconceptionTags?: MisconceptionTag[];
}

/**
 * Pure transition helper for a single exercise attempt so batched calls never clobber each other
 * and React StrictMode updaters remain side-effect free.
 */
export function applyExerciseAttemptTransition(
  cur: CourseProgressState,
  payload: ProgressAttemptInput,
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
    guidedTier: payload.guidedTier,
    effortBypassed: payload.effortBypassed,
    currentCombo: cur.comboStreak,
    now
  });
  const isEffectivelyCorrect = outcome.nextRecord.confidence
    ? outcome.nextRecord.confidence !== 'again'
    : payload.correct;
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
    },
    updatedAt: now
  };
  return { nextState, outcome, isEffectivelyCorrect };
}

export function applyExamBatchTransition(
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
    ],
    updatedAt: now
  };
  return { nextState, totalXp, promotions };
}

export function applyCardRecallTransition(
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
    },
    updatedAt: now
  };
  return { nextState, xpEarned: outcome.xpEarned };
}

export function applyMisconceptionTransition(
  cur: CourseProgressState,
  tag: MisconceptionTag,
  sourceId: string,
  now: number
): CourseProgressState {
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
  return {
    ...cur,
    misconceptionLog: {
      ...log,
      [tag]: {
        count: existing.count + 1,
        lastSeenAt: now,
        recentSourceIds: nextSources
      }
    },
    updatedAt: now
  };
}
