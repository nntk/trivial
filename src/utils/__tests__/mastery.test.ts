import { describe, expect, it } from 'vitest';
import type { PracticeExercise } from '../../types';
import {
  computeWeightedExamScore,
  evaluateCardRecall,
  evaluateExerciseAttempt,
  getComboMultiplier,
  getExerciseExamPoints,
  isCardRecallDue,
  isExerciseDue,
  isExerciseMistake
} from '../mastery';

const sampleExercise: PracticeExercise = {
  id: 'ex_1',
  stageId: 'stage_1',
  difficulty: 'standard',
  kind: 'true_false',
  relatedCardIds: ['thm_1'],
  title: { de: 'Test' },
  prompt: { de: 'Prompt' },
  correctBool: true,
  hints: [],
  solution: { de: 'Sol' }
};

describe('mastery evaluation & spaced repetition', () => {
  it('scales combo multipliers cleanly', () => {
    expect(getComboMultiplier(0)).toBe(1.0);
    expect(getComboMultiplier(2)).toBe(1.0);
    expect(getComboMultiplier(3)).toBe(1.25);
    expect(getComboMultiplier(5)).toBe(1.5);
    expect(getComboMultiplier(8)).toBe(2.0);
  });

  it('promotes clean practice answer to proficient and mastery challenge to mastered', () => {
    const now = 1_700_000_000_000;
    const first = evaluateExerciseAttempt({
      exercise: sampleExercise,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: 0,
      now
    });
    expect(first.nextLevel).toBe('proficient');
    expect(first.promoted).toBe(true);
    expect(first.xpEarned).toBeGreaterThan(0);
    expect(isExerciseDue(first.nextRecord, now + 1000)).toBe(false);
    expect(isExerciseDue(first.nextRecord, first.nextRecord.nextReviewAt)).toBe(true);

    const second = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: first.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'mastery',
      currentCombo: first.nextCombo,
      now: now + 1000
    });
    expect(second.nextLevel).toBe('mastered');
    expect(second.promoted).toBe(true);
    expect(second.nextCombo).toBe(2);
  });

  it('demotes on incorrect attempt and resets combo streak', () => {
    const now = 1_700_000_000_000;
    const prof = evaluateExerciseAttempt({
      exercise: sampleExercise,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: 4,
      now
    });
    const missed = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: prof.nextRecord,
      correct: false,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: prof.nextCombo,
      now: now + 1000
    });
    expect(missed.nextLevel).toBe('familiar');
    expect(missed.demoted).toBe(true);
    expect(missed.nextCombo).toBe(0);
    expect(missed.xpEarned).toBe(0);
    expect(isExerciseMistake(missed.nextRecord)).toBe(true);
  });

  it('computes weighted exam scores, Swiss grades, and card recall schedules', () => {
    expect(getExerciseExamPoints('warmup')).toBe(2);
    expect(getExerciseExamPoints('standard')).toBe(4);
    expect(getExerciseExamPoints('exam')).toBe(6);

    const qs: PracticeExercise[] = [
      { ...sampleExercise, id: 'q1', stageId: 's1', difficulty: 'warmup' },
      { ...sampleExercise, id: 'q2', stageId: 's1', difficulty: 'standard' },
      { ...sampleExercise, id: 'q3', stageId: 's2', difficulty: 'exam' }
    ];
    const score = computeWeightedExamScore(qs, { q1: true, q2: false, q3: true });
    expect(score.pointsEarned).toBe(8);
    expect(score.pointsMax).toBe(12);
    expect(score.swissGrade).toBe(4.25);
    expect(score.byStage).toHaveLength(2);

    const now = 1_700_000_000_000;
    const good = evaluateCardRecall(undefined, 'good', now);
    expect(good.xpEarned).toBe(10);
    expect(isCardRecallDue(good.nextRecord, now + 1000)).toBe(false);
    expect(isCardRecallDue(good.nextRecord, good.nextRecord.nextReviewAt)).toBe(true);

    // Repeating a non-due flashcard must not farm XP
    const repeatEarly = evaluateCardRecall(good.nextRecord, 'easy', now + 1000);
    expect(repeatEarly.xpEarned).toBe(0);

    // Reviewing once due awards XP again
    const reviewDue = evaluateCardRecall(good.nextRecord, 'easy', good.nextRecord.nextReviewAt);
    expect(reviewDue.xpEarned).toBe(15);

    const again = evaluateCardRecall(good.nextRecord, 'again', now);
    expect(again.xpEarned).toBe(0);
    expect(isCardRecallDue(again.nextRecord, now)).toBe(true);
  });

  it('prevents XP farming on non-due already-mastered exercises', () => {
    const now = 1_700_000_000_000;
    const first = evaluateExerciseAttempt({
      exercise: sampleExercise,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: 0,
      now
    });
    const mastered = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: first.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'mastery',
      currentCombo: first.nextCombo,
      now: now + 1000
    });
    expect(mastered.nextLevel).toBe('mastered');
    expect(mastered.xpEarned).toBeGreaterThan(0);

    const farmed = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: mastered.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: mastered.nextCombo,
      now: now + 2000
    });
    expect(farmed.xpEarned).toBe(0);
  });
});
