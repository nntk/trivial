import type {
  ExerciseDifficulty,
  ExerciseMasteryRecord,
  GuidedProofTier,
  MasteryLevel,
  PracticeExercise,
  SelfCheckConfidence
} from '../../types';
import { computeNextSm2Days, DAY_MS, isExerciseDue, updateSm2Ease } from './reviewSchedule';

export const MASTERY_POINTS: Record<MasteryLevel, number> = {
  not_started: 0,
  attempted: 0,
  familiar: 50,
  proficient: 80,
  mastered: 100
};

export const MASTERY_ORDER: Record<MasteryLevel, number> = {
  not_started: 0,
  attempted: 1,
  familiar: 2,
  proficient: 3,
  mastered: 4
};

export function getComboMultiplier(streak: number): number {
  if (streak >= 8) return 2.0;
  if (streak >= 5) return 1.5;
  if (streak >= 3) return 1.25;
  return 1.0;
}

export function getBaseExerciseXp(difficulty: ExerciseDifficulty): number {
  if (difficulty === 'warmup') return 20;
  if (difficulty === 'standard') return 35;
  return 50;
}

export function getMasteryLevel(
  record: ExerciseMasteryRecord | undefined,
  fallbackSolved: boolean = false
): MasteryLevel {
  if (record) return record.level;
  return fallbackSolved ? 'familiar' : 'not_started';
}

export interface AttemptOutcome {
  nextRecord: ExerciseMasteryRecord;
  xpEarned: number;
  prevLevel: MasteryLevel;
  nextLevel: MasteryLevel;
  promoted: boolean;
  demoted: boolean;
  nextCombo: number;
  multiplier: number;
}

export function evaluateExerciseAttempt(params: {
  exercise: PracticeExercise;
  prevRecord?: ExerciseMasteryRecord;
  correct: boolean;
  hintsUsed: number;
  mode: 'practice' | 'exam' | 'mastery';
  confidence?: SelfCheckConfidence;
  guidedTier?: GuidedProofTier;
  effortBypassed?: boolean;
  currentCombo: number;
  now?: number;
}): AttemptOutcome {
  const {
    exercise,
    prevRecord,
    correct,
    hintsUsed,
    mode,
    confidence,
    guidedTier,
    effortBypassed = false,
    currentCombo,
    now = Date.now()
  } = params;

  const prevLevel: MasteryLevel = prevRecord?.level ?? 'not_started';
  let nextLevel: MasteryLevel;

  const cappedConfidence: SelfCheckConfidence | undefined =
    effortBypassed && confidence === 'easy' ? 'good' : confidence;
  const effectiveCorrect = cappedConfidence ? cappedConfidence !== 'again' : correct;

  if (!effectiveCorrect) {
    if (prevLevel === 'mastered') nextLevel = 'proficient';
    else if (prevLevel === 'proficient') nextLevel = 'familiar';
    else nextLevel = 'attempted';
  } else if (mode === 'mastery' || mode === 'exam') {
    const cleanSolve = hintsUsed === 0 && !effortBypassed && cappedConfidence !== 'good';
    if (prevLevel === 'mastered') {
      nextLevel = 'mastered';
    } else if (prevLevel === 'proficient') {
      nextLevel = cleanSolve ? 'mastered' : 'proficient';
    } else {
      nextLevel = cleanSolve ? 'proficient' : 'familiar';
    }
  } else {
    if (exercise.kind === 'guided_proof' && guidedTier) {
      if (guidedTier === 'blank_page') {
        if (hintsUsed === 0 && !effortBypassed && cappedConfidence !== 'good') {
          nextLevel = 'mastered';
        } else {
          nextLevel =
            MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.proficient ? prevLevel : 'proficient';
        }
      } else if (guidedTier === 'faded') {
        if (hintsUsed === 0) {
          nextLevel =
            MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.proficient ? prevLevel : 'proficient';
        } else {
          nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.familiar ? prevLevel : 'familiar';
        }
      } else {
        nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.familiar ? prevLevel : 'familiar';
      }
    } else if (cappedConfidence === 'easy') {
      if (hintsUsed === 0 && !effortBypassed) {
        nextLevel = prevLevel === 'mastered' ? 'mastered' : 'proficient';
      } else {
        nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.familiar ? prevLevel : 'familiar';
      }
    } else if (cappedConfidence === 'good') {
      if (prevLevel === 'not_started' || prevLevel === 'attempted') {
        nextLevel = 'familiar';
      } else if (prevLevel === 'familiar' && hintsUsed === 0 && !effortBypassed) {
        nextLevel = 'proficient';
      } else {
        nextLevel = prevLevel;
      }
    } else {
      if (hintsUsed === 0 && !effortBypassed) {
        nextLevel = prevLevel === 'mastered' ? 'mastered' : 'proficient';
      } else {
        nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.familiar ? prevLevel : 'familiar';
      }
    }
  }

  const wasDue = !prevRecord || isExerciseDue(prevRecord, now);
  const scheduledMs =
    prevRecord && prevRecord.nextReviewAt > prevRecord.lastPracticedAt
      ? prevRecord.nextReviewAt - prevRecord.lastPracticedAt
      : 0;
  const elapsedMs = prevRecord ? Math.max(0, now - prevRecord.lastPracticedAt) : scheduledMs;
  const earlyReview = Boolean(
    effectiveCorrect &&
      prevRecord &&
      !wasDue &&
      scheduledMs > 0 &&
      elapsedMs < scheduledMs * 0.5 &&
      MASTERY_ORDER[nextLevel] <= MASTERY_ORDER[prevLevel]
  );

  const nextStreak = effectiveCorrect
    ? earlyReview
      ? (prevRecord?.streak ?? 0)
      : (prevRecord?.streak ?? 0) + 1
    : 0;
  const nextCombo = effectiveCorrect ? (earlyReview ? currentCombo : currentCombo + 1) : 0;
  const multiplier = getComboMultiplier(nextCombo);

  const quality: 2 | 4 | 5 = !effectiveCorrect
    ? 2
    : cappedConfidence === 'good' || hintsUsed > 0 || effortBypassed
    ? 4
    : 5;
  const nextEase = earlyReview
    ? (prevRecord?.easeFactor ?? 2.5)
    : updateSm2Ease(prevRecord?.easeFactor, quality);
  const prevIntervalDays =
    prevRecord && prevRecord.nextReviewAt > prevRecord.lastPracticedAt
      ? Math.round((prevRecord.nextReviewAt - prevRecord.lastPracticedAt) / DAY_MS)
      : 0;

  let reviewIntervalMs = 0;
  let nextReviewAt: number;
  if (earlyReview && prevRecord) {
    nextReviewAt = prevRecord.nextReviewAt;
  } else {
    if (!effectiveCorrect || nextLevel === 'attempted') {
      reviewIntervalMs = 0;
    } else if (nextLevel === 'mastered') {
      const sm2Days = computeNextSm2Days(
        Math.max(prevIntervalDays, 7),
        nextStreak,
        nextEase,
        cappedConfidence === 'good' || hintsUsed > 0 || effortBypassed ? 'good' : 'easy'
      );
      reviewIntervalMs = Math.max(7, sm2Days) * DAY_MS;
    } else if (nextLevel === 'proficient') {
      reviewIntervalMs =
        Math.max(3, Math.min(21, prevIntervalDays > 0 ? Math.round(prevIntervalDays * nextEase) : 3)) *
        DAY_MS;
    } else if (nextLevel === 'familiar') {
      reviewIntervalMs = DAY_MS;
    }
    if (effectiveCorrect && prevRecord && !wasDue && scheduledMs > 0 && reviewIntervalMs > scheduledMs) {
      const frac = Math.min(1, elapsedMs / scheduledMs);
      reviewIntervalMs = Math.round(scheduledMs + (reviewIntervalMs - scheduledMs) * frac);
    }
    nextReviewAt = now + reviewIntervalMs;
  }

  const promoted = MASTERY_ORDER[nextLevel] > MASTERY_ORDER[prevLevel];
  const demoted = MASTERY_ORDER[nextLevel] < MASTERY_ORDER[prevLevel];

  let xpEarned = 0;
  const eligibleForXp = promoted || !prevRecord || isExerciseDue(prevRecord, now);
  if (effectiveCorrect && eligibleForXp) {
    const base = getBaseExerciseXp(exercise.difficulty);
    const repeatFactor = promoted ? 1.0 : 0.45;
    const hintFactor = hintsUsed > 0 ? 0.75 : 1.0;
    const promotionBonus =
      promoted && (nextLevel === 'mastered' || mode === 'mastery') ? 40 : promoted ? 10 : 0;
    xpEarned = Math.round((base * repeatFactor * hintFactor + promotionBonus) * multiplier);
  }

  const nextRecord: ExerciseMasteryRecord = {
    level: nextLevel,
    attempts: (prevRecord?.attempts ?? 0) + 1,
    correctCount: (prevRecord?.correctCount ?? 0) + (effectiveCorrect ? 1 : 0),
    streak: nextStreak,
    hintsUsed: (prevRecord?.hintsUsed ?? 0) + hintsUsed,
    lastPracticedAt: earlyReview && prevRecord ? prevRecord.lastPracticedAt : now,
    nextReviewAt,
    easeFactor: nextEase,
    confidence: cappedConfidence
  };

  return {
    nextRecord,
    xpEarned,
    prevLevel,
    nextLevel,
    promoted,
    demoted,
    nextCombo,
    multiplier
  };
}

/** Realistic university exam point weights by difficulty tier. */
export function getExerciseExamPoints(difficulty: ExerciseDifficulty): number {
  if (difficulty === 'warmup') return 2;
  if (difficulty === 'standard') return 4;
  return 6;
}

export interface WeightedExamBreakdown {
  pointsEarned: number;
  pointsMax: number;
  pct: number;
  swissGrade: number;
  byStage: Array<{ stageId: string; earned: number; max: number; correct: number; total: number }>;
}

/** Computes weighted exam points, Swiss grade (1.00-6.00), and per-chapter breakdown. */
export function computeWeightedExamScore(
  questions: PracticeExercise[],
  correctById: Record<string, boolean>
): WeightedExamBreakdown {
  let pointsEarned = 0;
  let pointsMax = 0;
  const stageMap = new Map<
    string,
    { stageId: string; earned: number; max: number; correct: number; total: number }
  >();

  for (const q of questions) {
    const pts = getExerciseExamPoints(q.difficulty);
    const ok = Boolean(correctById[q.id]);
    pointsMax += pts;
    if (ok) pointsEarned += pts;

    let entry = stageMap.get(q.stageId);
    if (!entry) {
      entry = { stageId: q.stageId, earned: 0, max: 0, correct: 0, total: 0 };
      stageMap.set(q.stageId, entry);
    }
    entry.max += pts;
    entry.total += 1;
    if (ok) {
      entry.earned += pts;
      entry.correct += 1;
    }
  }

  const ratio = pointsMax > 0 ? pointsEarned / pointsMax : 0;
  const pct = Math.round(ratio * 100);
  const swissGrade = Math.min(6, Math.max(1, Math.round((1 + 5 * ratio) * 4) / 4));

  return {
    pointsEarned,
    pointsMax,
    pct,
    swissGrade,
    byStage: Array.from(stageMap.values())
  };
}
