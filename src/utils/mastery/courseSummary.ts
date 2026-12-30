import type {
  ChapterStage,
  CourseData,
  CourseProgressState,
  ExerciseMasteryRecord,
  MasteryLevel,
  MasterySeal
} from '../../types';
import { getCourseIndex } from '../courseIndex';
import { getUnlockedStageIds, isExerciseDue } from './reviewSchedule';
import { getMasteryLevel, MASTERY_POINTS } from './examScoring';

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
  if (detailsReady && overallPct >= 85 && bossDone >= course.bosses.length) {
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
    const eRatio = stageExercises.length > 0 ? pts / (stageExercises.length * 100) : detailsReady ? 1 : 0;
    const masteryPct = Math.round((detailsReady ? 0.4 * tRatio + 0.6 * eRatio : tRatio) * 100);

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
    if (card.category === 'auxiliary' || card.category === 'catalyst' || !unlockedSet.has(card.id))
      continue;
    const rec = cardRecall[card.id];
    if (rec && now >= rec.nextReviewAt) {
      flashcardsDueCount += 1;
    }
  }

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
