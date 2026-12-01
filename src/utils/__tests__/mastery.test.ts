import { describe, expect, it } from 'vitest';
import type { CourseData, CourseProgressState, PracticeExercise } from '../../types';
import {
  collectUpcomingReviewTimestamps,
  computeReviewForecast,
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

  it('buckets overdue and upcoming exercises and flashcards into a 7-day forecast', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = new Date(2026, 4, 10, 12, 0, 0).getTime();
    const miniCourse: CourseData = {
      courseId: 'mini',
      defaultLocale: 'de',
      shortLabel: { de: 'Mini' },
      title: { de: 'Mini' },
      subtitle: { de: 'Mini' },
      chapters: [{ key: 'Ch. 1', label: { de: 'Ch 1' } }],
      chapterStages: [
        {
          id: 'stage_1',
          key: 'Ch. 1',
          chapterPrefixes: ['1'],
          shortTitle: { de: 'S1' },
          label: { de: 'Stage 1' },
          starterCardIds: ['c1'],
          theoremIds: ['thm_1']
        }
      ],
      cards: [
        {
          id: 'c1',
          category: 'axiom',
          chapterRef: '1.1',
          isStarter: true,
          text: { de: { title: 'C1', shortDesc: '', intuition: '' } }
        },
        {
          id: 'thm_1',
          category: 'theorem',
          chapterRef: '1.2',
          isStarter: false,
          text: { de: { title: 'T1', shortDesc: '', intuition: '' } }
        }
      ],
      recipes: [],
      nearMisses: [],
      bosses: [],
      exercises: [
        { ...sampleExercise, id: 'ex_overdue', stageId: 'stage_1' },
        { ...sampleExercise, id: 'ex_in_2d', stageId: 'stage_1' },
        { ...sampleExercise, id: 'ex_in_10d', stageId: 'stage_1' }
      ]
    };

    const progress: CourseProgressState = {
      unlockedIds: ['c1', 'thm_1'],
      defeatedBossIds: [],
      solvedExerciseIds: ['ex_overdue', 'ex_in_2d'],
      sandboxMode: false,
      xp: 0,
      comboStreak: 0,
      bestCombo: 0,
      exerciseMastery: {
        ex_overdue: {
          level: 'familiar',
          attempts: 1,
          correctCount: 1,
          streak: 1,
          hintsUsed: 0,
          lastPracticedAt: now - 2 * dayMs,
          nextReviewAt: now - dayMs
        },
        ex_in_2d: {
          level: 'proficient',
          attempts: 1,
          correctCount: 1,
          streak: 1,
          hintsUsed: 0,
          lastPracticedAt: now,
          nextReviewAt: now + 2 * dayMs
        },
        ex_in_10d: {
          level: 'mastered',
          attempts: 2,
          correctCount: 2,
          streak: 2,
          hintsUsed: 0,
          lastPracticedAt: now,
          nextReviewAt: now + 10 * dayMs
        }
      },
      cardRecall: {
        c1: {
          streak: 1,
          intervalDays: 1,
          lastReviewedAt: now,
          nextReviewAt: now + dayMs,
          lastRating: 'good'
        },
        thm_1: {
          streak: 0,
          intervalDays: 0,
          lastReviewedAt: now - 1000,
          nextReviewAt: now - 1000,
          lastRating: 'again'
        }
      },
      solvedCounterexampleKeys: [],
      dailyActivity: {},
      examHistory: []
    };

    const forecast = computeReviewForecast(miniCourse, progress, 7, now);
    expect(forecast).toHaveLength(7);
    expect(forecast[0].exercisesDue).toBe(1);
    expect(forecast[0].flashcardsDue).toBe(1);
    expect(forecast[0].totalDue).toBe(2);
    expect(forecast[1].flashcardsDue).toBe(1);
    expect(forecast[2].exercisesDue).toBe(1);
    expect(forecast[6].totalDue).toBe(0);

    const schedule = collectUpcomingReviewTimestamps([miniCourse], { mini: progress }, now);
    expect(schedule.dueNow).toBe(2);
    expect(schedule.upcomingTimestamps).toHaveLength(5);
  });
});
