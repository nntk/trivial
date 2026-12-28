import type {
  CardRecallRecord,
  ChapterStage,
  CourseData,
  CourseProgressState,
  ExerciseDifficulty,
  ExerciseMasteryRecord,
  GuidedProofTier,
  MasteryLevel,
  MasterySeal,
  PracticeExercise,
  SelfCheckConfidence
} from '../types';
import { getCourseIndex } from './courseIndex';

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

const DAY_MS = 24 * 60 * 60 * 1000;

const SM2_DEFAULT_EASE = 2.5;
const SM2_MIN_EASE = 1.3;
const SM2_MAX_EASE = 3.0;
const SM2_MAX_INTERVAL_DAYS = 90;

function updateSm2Ease(prevEase: number | undefined, quality: 2 | 4 | 5): number {
  const ef =
    typeof prevEase === 'number' && Number.isFinite(prevEase)
      ? Math.min(SM2_MAX_EASE, Math.max(SM2_MIN_EASE, prevEase))
      : SM2_DEFAULT_EASE;
  const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  return Math.round(Math.min(SM2_MAX_EASE, Math.max(SM2_MIN_EASE, ef + delta)) * 100) / 100;
}

function computeNextSm2Days(
  prevIntervalDays: number,
  nextStreak: number,
  easeFactor: number,
  rating: SelfCheckConfidence
): number {
  if (rating === 'again') return 0;
  let days: number;
  if (nextStreak <= 1) {
    days = rating === 'easy' ? 3 : 1;
  } else if (nextStreak === 2) {
    days = rating === 'easy' ? 8 : 6;
  } else {
    const base = Math.max(prevIntervalDays, 6);
    days = Math.round(base * easeFactor * (rating === 'easy' ? 1.3 : 1));
  }
  // Guarantee monotonicity on 'good'/'easy' so rating 'good' after a streak of 'easy' never shrinks the interval
  if (prevIntervalDays > 0 && days < prevIntervalDays) {
    days = prevIntervalDays;
  }
  return Math.min(SM2_MAX_INTERVAL_DAYS, Math.max(1, days));
}

export function getTodayKey(now: number = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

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

export function isExerciseDue(
  record: ExerciseMasteryRecord | undefined,
  now: number = Date.now()
): boolean {
  if (!record || record.level === 'not_started') return false;
  if (record.level === 'attempted') return true;
  return now >= record.nextReviewAt;
}

export function getUnlockedStageIds(
  course: CourseData,
  unlockedSet: Set<string>,
  sandboxMode: boolean
): Set<string> {
  const set = new Set<string>();
  course.chapterStages.forEach((st) => {
    const cleared =
      st.theoremIds.length === 0 || st.theoremIds.every((tid) => unlockedSet.has(tid));
    if (sandboxMode || cleared) {
      set.add(st.id);
    }
  });
  return set;
}

export function getDueExercises(
  course: CourseData,
  unlockedStageIds: Set<string>,
  masteryMap: Record<string, ExerciseMasteryRecord>,
  now: number = Date.now()
): PracticeExercise[] {
  return course.exercises
    .filter((ex) => unlockedStageIds.has(ex.stageId) && isExerciseDue(masteryMap[ex.id], now))
    .sort((a, b) => {
      const ra = masteryMap[a.id];
      const rb = masteryMap[b.id];
      // Attempted first, then most overdue
      if (ra?.level === 'attempted' && rb?.level !== 'attempted') return -1;
      if (rb?.level === 'attempted' && ra?.level !== 'attempted') return 1;
      return (ra?.nextReviewAt ?? 0) - (rb?.nextReviewAt ?? 0);
    });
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

  // Effort-gate bypass strictly prevents 'easy' rating or direct mastered/proficient jump
  const cappedConfidence: SelfCheckConfidence | undefined =
    effortBypassed && confidence === 'easy' ? 'good' : confidence;
  const effectiveCorrect = cappedConfidence ? cappedConfidence !== 'again' : correct;

  if (!effectiveCorrect) {
    if (prevLevel === 'mastered') nextLevel = 'proficient';
    else if (prevLevel === 'proficient') nextLevel = 'familiar';
    else nextLevel = 'attempted';
  } else if (mode === 'mastery' || mode === 'exam') {
    if (prevLevel === 'mastered') {
      nextLevel = 'mastered';
    } else if (prevLevel === 'proficient') {
      nextLevel = hintsUsed === 0 && !effortBypassed ? 'mastered' : 'proficient';
    } else {
      nextLevel = hintsUsed === 0 && !effortBypassed ? 'proficient' : 'familiar';
    }
  } else {
    // Practice mode
    if (exercise.kind === 'guided_proof' && guidedTier) {
      if (guidedTier === 'blank_page') {
        if (hintsUsed === 0 && !effortBypassed) {
          nextLevel = 'mastered';
        } else {
          nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.proficient ? prevLevel : 'proficient';
        }
      } else if (guidedTier === 'faded') {
        if (hintsUsed === 0) {
          nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.proficient ? prevLevel : 'proficient';
        } else {
          nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.familiar ? prevLevel : 'familiar';
        }
      } else {
        // Scaffolded tier caps at 'familiar' until student advances to Faded/Blank Page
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
      // Auto-graded true_false / multiple_choice in practice
      if (hintsUsed === 0 && !effortBypassed) {
        nextLevel = prevLevel === 'mastered' ? 'mastered' : 'proficient';
      } else {
        nextLevel = MASTERY_ORDER[prevLevel] >= MASTERY_ORDER.familiar ? prevLevel : 'familiar';
      }
    }
  }

  const nextStreak = effectiveCorrect ? (prevRecord?.streak ?? 0) + 1 : 0;
  const nextCombo = effectiveCorrect ? currentCombo + 1 : 0;
  const multiplier = getComboMultiplier(nextCombo);

  const quality: 2 | 4 | 5 = !effectiveCorrect
    ? 2
    : cappedConfidence === 'good' || hintsUsed > 0 || effortBypassed
    ? 4
    : 5;
  const nextEase = updateSm2Ease(prevRecord?.easeFactor, quality);
  const prevIntervalDays =
    prevRecord && prevRecord.nextReviewAt > prevRecord.lastPracticedAt
      ? Math.round((prevRecord.nextReviewAt - prevRecord.lastPracticedAt) / DAY_MS)
      : 0;

  let reviewIntervalMs = 0;
  if (!effectiveCorrect || nextLevel === 'attempted') {
    // Any missed exercise (including demotions from mastered/proficient) is immediately due for review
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
    reviewIntervalMs = Math.max(3, Math.min(21, prevIntervalDays > 0 ? Math.round(prevIntervalDays * nextEase) : 3)) * DAY_MS;
  } else if (nextLevel === 'familiar') {
    reviewIntervalMs = DAY_MS;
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
    lastPracticedAt: now,
    nextReviewAt: now + reviewIntervalMs,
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

export interface ChapterMasteryStat {
  stage: ChapterStage;
  stageIndex: number;
  isUnlocked: boolean;
  theoremsDone: number;
  theoremsTotal: number;
  exercisesTotal: number;
  levelCounts: Record<MasteryLevel, number>;
  dueCount: number;
  masteryPct: number;
}

export interface CourseMasterySummary {
  overallPct: number;
  swissGrade: number;
  seal: MasterySeal;
  theoremDone: number;
  theoremTotal: number;
  bossDone: number;
  bossTotal: number;
  exerciseTotal: number;
  exercisePointsEarned: number;
  exercisePointsMax: number;
  levelCounts: Record<MasteryLevel, number>;
  dueCount: number;
  flashcardsDueCount: number;
  chapterStats: ChapterMasteryStat[];
  recommendedNext:
    | { kind: 'review_due'; count: number }
    | { kind: 'mastery_challenge'; count: number }
    | { kind: 'practice_stage'; stage: ChapterStage; remaining: number }
    | { kind: 'unlock_theorems'; stage: ChapterStage; remaining: number }
    | { kind: 'fight_boss'; bossId: string }
    | { kind: 'all_mastered' };
}

export function computeCourseMasterySummary(
  course: CourseData,
  progress: CourseProgressState,
  now: number = Date.now()
): CourseMasterySummary {
  const unlockedSet = new Set(progress.unlockedIds);
  const defeatedSet = new Set(progress.defeatedBossIds);
  const solvedSet = new Set(progress.solvedExerciseIds);
  const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);

  const allTheoremIds = course.chapterStages.flatMap((s) => s.theoremIds);
  const theoremTotal = allTheoremIds.length;
  const theoremDone = allTheoremIds.filter((id) => unlockedSet.has(id)).length;

  const bossTotal = course.bosses.length;
  const bossDone = course.bosses.filter((b) => defeatedSet.has(b.id)).length;

  const levelCounts: Record<MasteryLevel, number> = {
    not_started: 0,
    attempted: 0,
    familiar: 0,
    proficient: 0,
    mastered: 0
  };

  let exercisePointsEarned = 0;
  let dueCount = 0;
  let promotableCount = 0;

  course.exercises.forEach((ex) => {
    const rec = progress.exerciseMastery[ex.id];
    const lvl = getMasteryLevel(rec, solvedSet.has(ex.id));
    levelCounts[lvl] += 1;
    exercisePointsEarned += MASTERY_POINTS[lvl];
    if (unlockedStageIds.has(ex.stageId)) {
      if (isExerciseDue(rec, now)) dueCount += 1;
      if (lvl === 'familiar' || lvl === 'proficient') promotableCount += 1;
    }
  });

  const exerciseTotal = course.exercises.length;
  const exercisePointsMax = Math.max(1, exerciseTotal * 100);

  const detailsReady = course.detailsLoaded !== false;
  const theoremRatio = theoremTotal > 0 ? theoremDone / theoremTotal : 1;
  const exerciseRatio =
    exerciseTotal > 0 ? exercisePointsEarned / exercisePointsMax : detailsReady ? 1 : 0;
  const bossRatio = bossTotal > 0 ? bossDone / bossTotal : detailsReady ? 1 : 0;

  const overallRatio = detailsReady
    ? 0.35 * theoremRatio + 0.5 * exerciseRatio + 0.15 * bossRatio
    : theoremRatio;
  const overallPct = Math.round(overallRatio * 100);
  const swissGrade = Math.min(6, Math.max(1, Math.round((1 + 5 * overallRatio) * 4) / 4));

  let seal: MasterySeal = 'novice';
  if (overallPct >= 85 && bossDone >= course.bosses.length) {
    seal = 'qed_master';
  } else if (overallPct >= 75) {
    seal = 'magister';
  } else if (overallPct >= 50) {
    seal = 'scholar';
  } else if (overallPct >= 25) {
    seal = 'apprentice';
  }

  const courseIdx = getCourseIndex(course);
  const chapterStats: ChapterMasteryStat[] = course.chapterStages.map((stage, stageIndex) => {
    const stageExercises = courseIdx.exercisesByStageId.get(stage.id) || [];
    const counts: Record<MasteryLevel, number> = {
      not_started: 0,
      attempted: 0,
      familiar: 0,
      proficient: 0,
      mastered: 0
    };
    let pts = 0;
    let stageDue = 0;
    stageExercises.forEach((ex) => {
      const rec = progress.exerciseMastery[ex.id];
      const lvl = getMasteryLevel(rec, solvedSet.has(ex.id));
      counts[lvl] += 1;
      pts += MASTERY_POINTS[lvl];
      if (unlockedStageIds.has(stage.id) && isExerciseDue(rec, now)) stageDue += 1;
    });
    const tDone = stage.theoremIds.filter((tid) => unlockedSet.has(tid)).length;
    const tTotal = stage.theoremIds.length;
    const tRatio = tTotal > 0 ? tDone / tTotal : 1;
    const eRatio = stageExercises.length > 0 ? pts / (stageExercises.length * 100) : 1;
    const masteryPct = Math.round((0.4 * tRatio + 0.6 * eRatio) * 100);

    return {
      stage,
      stageIndex,
      isUnlocked: unlockedStageIds.has(stage.id),
      theoremsDone: tDone,
      theoremsTotal: tTotal,
      exercisesTotal: stageExercises.length,
      levelCounts: counts,
      dueCount: stageDue,
      masteryPct
    };
  });

  const cardRecall = progress.cardRecall || {};
  let flashcardsDueCount = 0;
  for (const card of course.cards) {
    if (card.category === 'auxiliary' || card.category === 'catalyst' || !unlockedSet.has(card.id)) continue;
    const rec = cardRecall[card.id];
    if (rec && now >= rec.nextReviewAt) {
      flashcardsDueCount += 1;
    }
  }

  // Determine single highest-value Recommended Next action
  let recommendedNext: CourseMasterySummary['recommendedNext'] = { kind: 'all_mastered' };
  const readyBoss = course.bosses.find(
    (b) => !defeatedSet.has(b.id) && b.requiredTheoremIds.every((id) => unlockedSet.has(id))
  );
  const firstIncompleteStage = chapterStats.find((s) => s.theoremsDone < s.theoremsTotal);
  const firstUnpracticedStage = chapterStats.find(
    (s) => s.isUnlocked && s.levelCounts.not_started > 0
  );

  if (dueCount > 0) {
    recommendedNext = { kind: 'review_due', count: dueCount };
  } else if (promotableCount >= 3) {
    recommendedNext = { kind: 'mastery_challenge', count: promotableCount };
  } else if (readyBoss) {
    recommendedNext = { kind: 'fight_boss', bossId: readyBoss.id };
  } else if (firstIncompleteStage) {
    recommendedNext = {
      kind: 'unlock_theorems',
      stage: firstIncompleteStage.stage,
      remaining: firstIncompleteStage.theoremsTotal - firstIncompleteStage.theoremsDone
    };
  } else if (firstUnpracticedStage) {
    recommendedNext = {
      kind: 'practice_stage',
      stage: firstUnpracticedStage.stage,
      remaining: firstUnpracticedStage.levelCounts.not_started
    };
  } else if (promotableCount > 0) {
    recommendedNext = { kind: 'mastery_challenge', count: promotableCount };
  }

  return {
    overallPct,
    swissGrade,
    seal,
    theoremDone,
    theoremTotal: allTheoremIds.length,
    bossDone,
    bossTotal: course.bosses.length,
    exerciseTotal,
    exercisePointsEarned,
    exercisePointsMax,
    levelCounts,
    dueCount,
    flashcardsDueCount,
    chapterStats,
    recommendedNext
  };
}

export type TheoremNodeStatus = 'locked' | 'craftable' | 'discovered' | 'mastered';

export function getTheoremNodeStatus(
  cardId: string,
  course: CourseData,
  unlockedSet: Set<string>,
  masteryMap: Record<string, ExerciseMasteryRecord>,
  solvedSet: Set<string>,
  sandboxMode: boolean = true,
  highestUnlockedStageIndex?: number
): TheoremNodeStatus {
  const courseIdx = getCourseIndex(course);
  if (unlockedSet.has(cardId)) {
    const linked = courseIdx.exercisesByCardId.get(cardId);
    if (linked && linked.length > 0) {
      const allStrong = linked.every((ex) => {
        const lvl = getMasteryLevel(masteryMap[ex.id], solvedSet.has(ex.id));
        return lvl === 'proficient' || lvl === 'mastered';
      });
      if (allStrong) return 'mastered';
    }
    return 'discovered';
  }
  const recipe = courseIdx.recipeByOutput[cardId];
  if (recipe && unlockedSet.has(recipe.inputs[0]) && unlockedSet.has(recipe.inputs[1])) {
    if (!sandboxMode && highestUnlockedStageIndex !== undefined) {
      const outStageIdx = courseIdx.stageIndexByCardId[cardId] ?? 0;
      if (outStageIdx > highestUnlockedStageIndex) return 'locked';
    }
    return 'craftable';
  }
  return 'locked';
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

/** Schedules spaced repetition for Grimoire definition/theorem flashcards using SM-2. */
export function evaluateCardRecall(
  prev: CardRecallRecord | undefined,
  rating: SelfCheckConfidence,
  now: number = Date.now()
): { nextRecord: CardRecallRecord; xpEarned: number } {
  if (rating === 'again') {
    return {
      nextRecord: {
        streak: 0,
        intervalDays: 0,
        lastReviewedAt: now,
        nextReviewAt: now,
        easeFactor: updateSm2Ease(prev?.easeFactor, 2),
        lastRating: 'again'
      },
      xpEarned: 0
    };
  }
  const wasDue = isCardRecallDue(prev, now);
  const nextStreak = (prev?.streak ?? 0) + 1;
  const nextEase = updateSm2Ease(prev?.easeFactor, rating === 'easy' ? 5 : 4);
  const intervalDays = computeNextSm2Days(prev?.intervalDays ?? 0, nextStreak, nextEase, rating);
  return {
    nextRecord: {
      streak: nextStreak,
      intervalDays,
      lastReviewedAt: now,
      nextReviewAt: now + intervalDays * DAY_MS,
      easeFactor: nextEase,
      lastRating: rating
    },
    xpEarned: wasDue ? (rating === 'easy' ? 15 : 10) : 0
  };
}

export function isCardRecallDue(
  record: CardRecallRecord | undefined,
  now: number = Date.now()
): boolean {
  if (!record) return true;
  return now >= record.nextReviewAt;
}

/**
 * Identifies exercises that belong in the Mistake Notebook.
 * Clears automatically once the student recovers to `mastered` or builds a 2+ correct streak.
 */
export function isExerciseMistake(record: ExerciseMasteryRecord | undefined): boolean {
  if (!record || record.attempts === 0) return false;
  if (record.level === 'attempted' || record.confidence === 'again') return true;
  if (record.level === 'mastered' || record.streak >= 2) return false;
  return record.attempts > record.correctCount;
}

export interface ReviewForecastDay {
  dayOffset: number;
  dateKey: string;
  label: string;
  exercisesDue: number;
  flashcardsDue: number;
  totalDue: number;
}

/**
 * Computes a multi-day spaced-repetition forecast (Day 0 = overdue + due today,
 * Day 1..N-1 = upcoming days) across unlocked exercises and scheduled flashcards.
 */
export function computeReviewForecast(
  course: CourseData,
  progress: CourseProgressState,
  days: number = 7,
  now: number = Date.now()
): ReviewForecastDay[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const baseYear = startOfToday.getFullYear();
  const baseMonth = startOfToday.getMonth();
  const baseDate = startOfToday.getDate();

  // Calendar-day boundaries (safe across 23h/25h DST transitions)
  const dayStarts: number[] = [];
  const buckets: ReviewForecastDay[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(baseYear, baseMonth, baseDate + i);
    const dayTs = d.getTime();
    dayStarts.push(dayTs);
    buckets.push({
      dayOffset: i,
      dateKey: getTodayKey(dayTs),
      label: `${d.getDate()}.${d.getMonth() + 1}`,
      exercisesDue: 0,
      flashcardsDue: 0,
      totalDue: 0
    });
  }
  const endBoundMs = new Date(baseYear, baseMonth, baseDate + days).getTime();

  const unlockedSet = new Set(progress.unlockedIds);
  const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);

  const bucketIndexFor = (ts: number): number => {
    if (days <= 0) return -1;
    if (ts >= endBoundMs) return days;
    for (let i = days - 1; i >= 1; i--) {
      if (ts >= dayStarts[i]) return i;
    }
    return 0;
  };

  for (const ex of course.exercises) {
    if (!unlockedStageIds.has(ex.stageId)) continue;
    const rec = progress.exerciseMastery[ex.id];
    if (!rec || rec.level === 'not_started') continue;
    const idx = rec.level === 'attempted' ? 0 : bucketIndexFor(rec.nextReviewAt);
    if (idx >= 0 && idx < days) {
      buckets[idx].exercisesDue += 1;
      buckets[idx].totalDue += 1;
    }
  }

  const cardRecall = progress.cardRecall || {};
  for (const card of course.cards) {
    if (card.category === 'auxiliary' || card.category === 'catalyst' || !unlockedSet.has(card.id)) continue;
    const rec = cardRecall[card.id];
    if (!rec) continue;
    const idx = bucketIndexFor(rec.nextReviewAt);
    if (idx >= 0 && idx < days) {
      buckets[idx].flashcardsDue += 1;
      buckets[idx].totalDue += 1;
    }
  }

  return buckets;
}

/**
 * Collects all scheduled spaced-repetition review timestamps across all courses
 * so the Service Worker can compute live due counts from IndexedDB offline.
 */
export function collectUpcomingReviewTimestamps(
  courses: CourseData[],
  progressByCourse: Record<string, CourseProgressState>,
  now: number = Date.now()
): { dueNow: number; upcomingTimestamps: number[] } {
  const upcomingTimestamps: number[] = [];

  for (const course of courses) {
    const progress = progressByCourse[course.courseId];
    if (!progress) continue;
    const unlockedSet = new Set(progress.unlockedIds);
    const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);

    for (const ex of course.exercises) {
      if (!unlockedStageIds.has(ex.stageId)) continue;
      const rec = progress.exerciseMastery[ex.id];
      if (!rec || rec.level === 'not_started') continue;
      upcomingTimestamps.push(rec.level === 'attempted' ? now : rec.nextReviewAt);
    }

    const cardRecall = progress.cardRecall || {};
    for (const card of course.cards) {
      if (card.category === 'auxiliary' || card.category === 'catalyst' || !unlockedSet.has(card.id)) {
        continue;
      }
      const rec = cardRecall[card.id];
      if (!rec) continue;
      upcomingTimestamps.push(rec.nextReviewAt);
    }
  }

  const dueNow = upcomingTimestamps.filter((ts) => ts <= now).length;
  return { dueNow, upcomingTimestamps };
}
