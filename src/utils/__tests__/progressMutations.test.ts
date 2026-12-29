import { describe, expect, it } from 'vitest';
import { COURSES } from '../../data/courses';
import { createEmptyCourseProgress } from '../progress';
import {
  applyCardRecallTransition,
  applyExamBatchTransition,
  applyExerciseAttemptTransition,
  applyMisconceptionTransition
} from '../progressMutations';
import type { PracticeExercise } from '../../types';

const sampleExercise: PracticeExercise = {
  id: 'test_ex_1',
  stageId: 'st1',
  difficulty: 'standard',
  kind: 'self_check',
  relatedCardIds: [],
  title: { de: 'Test' },
  prompt: { de: 'Beweise.' },
  hints: [],
  solution: { de: 'Lösung.' }
};

describe('progressMutations', () => {
  it('applyExerciseAttemptTransition updates mastery, solvedExerciseIds, XP, and dailyActivity', () => {
    const empty = createEmptyCourseProgress(COURSES[0], false);
    const now = Date.UTC(2026, 5, 1, 12, 0, 0);
    const res = applyExerciseAttemptTransition(
      empty,
      {
        exercise: sampleExercise,
        correct: true,
        hintsUsed: 0,
        mode: 'practice',
        confidence: 'easy'
      },
      '2026-06-01',
      now
    );

    expect(res.isEffectivelyCorrect).toBe(true);
    expect(res.nextState.solvedExerciseIds).toContain('test_ex_1');
    expect(res.nextState.exerciseMastery.test_ex_1.level).toBe('proficient');
    expect(res.nextState.xp).toBeGreaterThan(0);
    expect(res.nextState.dailyActivity['2026-06-01'].solved).toBe(1);
  });

  it('applyExamBatchTransition records weighted examHistory with consistent key order', () => {
    const empty = createEmptyCourseProgress(COURSES[0], false);
    const now = Date.UTC(2026, 5, 1, 12, 0, 0);
    const res = applyExamBatchTransition(
      empty,
      [{ exercise: sampleExercise, correct: true }],
      'mock',
      '2026-06-01',
      now,
      0
    );

    expect(res.nextState.examHistory).toHaveLength(1);
    const entry = res.nextState.examHistory[0];
    expect(entry.pointsEarned).toBe(4);
    expect(entry.pointsMax).toBe(4);
    expect(entry.swissGrade).toBe(6);
    expect(Object.keys(entry)).toEqual([
      'timestamp',
      'mode',
      'correct',
      'total',
      'xpEarned',
      'pointsEarned',
      'pointsMax',
      'swissGrade'
    ]);
  });

  it('applyCardRecallTransition schedules SM-2 recall and awards XP on due cards', () => {
    const empty = createEmptyCourseProgress(COURSES[0], false);
    const now = Date.UTC(2026, 5, 1, 12, 0, 0);
    const res = applyCardRecallTransition(empty, 'ana_def_set', 'good', '2026-06-01', now);
    expect(res.xpEarned).toBe(10);
    expect(res.nextState.cardRecall?.ana_def_set.intervalDays).toBe(1);
    expect(res.nextState.xp).toBe(10);
  });

  it('applyMisconceptionTransition deduplicates recentSourceIds and caps at 8', () => {
    let state = createEmptyCourseProgress(COURSES[0], false);
    for (let i = 0; i < 10; i++) {
      state = applyMisconceptionTransition(state, 'quantifier_order', `ex_${i}`, 1000 + i);
    }
    const rec = state.misconceptionLog?.quantifier_order;
    expect(rec?.count).toBe(10);
    expect(rec?.recentSourceIds).toHaveLength(8);
    expect(rec?.recentSourceIds[0]).toBe('ex_9');
  });
});
