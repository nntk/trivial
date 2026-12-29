import { describe, expect, it } from 'vitest';
import { COURSES } from '../../data/courses';
import {
  getHighestUnlockedStageIndex,
  getStagesForSemesterWeek,
  getUnlockedStageIds,
  isCardRecallDue,
  isExerciseDue
} from '../../data/progressionRules';

describe('progressionRules', () => {
  const course = COURSES[0];

  it('unlocks stages progressively in Campaign mode and all stages in Sandbox mode', () => {
    expect(getHighestUnlockedStageIndex(course, [], false)).toBe(0);
    expect(getHighestUnlockedStageIndex(course, [], true)).toBe(course.chapterStages.length - 1);

    const stage0Theorems = course.chapterStages[0].theoremIds;
    expect(getHighestUnlockedStageIndex(course, stage0Theorems, false)).toBe(1);

    const unlockedStageIds = getUnlockedStageIds(course, new Set(stage0Theorems), false);
    expect(unlockedStageIds.has(course.chapterStages[0].id)).toBe(true);
    expect(unlockedStageIds.has(course.chapterStages[1].id)).toBe(false);
  });

  it('filters stages by UZH semesterWeek 1..14', () => {
    const w1 = getStagesForSemesterWeek(course, 1);
    const all = getStagesForSemesterWeek(course, null);
    expect(w1.length).toBeGreaterThan(0);
    expect(w1.length).toBeLessThanOrEqual(all.length);
  });

  it('evaluates exercise and flashcard due predicates accurately', () => {
    const now = 1_000_000;
    expect(isExerciseDue(undefined, now)).toBe(false);
    expect(
      isExerciseDue(
        {
          level: 'attempted',
          attempts: 1,
          correctCount: 0,
          streak: 0,
          hintsUsed: 0,
          lastPracticedAt: now,
          nextReviewAt: now + 99999
        },
        now
      )
    ).toBe(true);
    expect(
      isExerciseDue(
        {
          level: 'familiar',
          attempts: 1,
          correctCount: 1,
          streak: 1,
          hintsUsed: 0,
          lastPracticedAt: now,
          nextReviewAt: now + 1000
        },
        now
      )
    ).toBe(false);
    expect(isCardRecallDue(undefined, now)).toBe(true);
    expect(
      isCardRecallDue(
        {
          streak: 1,
          intervalDays: 1,
          lastReviewedAt: now,
          nextReviewAt: now + 5000,
          lastRating: 'good'
        },
        now
      )
    ).toBe(false);
  });
});
