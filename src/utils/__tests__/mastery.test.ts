import { describe, expect, it } from 'vitest';
import type { CourseData, CourseProgressState, ExerciseMasteryRecord, PracticeExercise } from '../../types';
import {
  collectUpcomingReviewTimestamps,
  computeCourseMasterySummary,
  computeReviewForecast,
  computeWeightedExamScore,
  evaluateCardRecall,
  evaluateExerciseAttempt,
  getComboMultiplier,
  getExerciseExamPoints,
  getTheoremNodeStatus,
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

  it('marks demoted exercises immediately due, clears mistakes on recovery, and enforces hints + campaign locks', () => {
    const now = 1_700_000_000_000;
    const prof = evaluateExerciseAttempt({
      exercise: sampleExercise,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: 0,
      now
    });
    expect(prof.nextLevel).toBe('proficient');

    // Hints block proficient -> mastered in mastery mode
    const hintedMastery = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: prof.nextRecord,
      correct: true,
      hintsUsed: 1,
      mode: 'mastery',
      currentCombo: 1,
      now: now + 1000
    });
    expect(hintedMastery.nextLevel).toBe('proficient');

    // Failing a proficient exercise makes it immediately due for review
    const missed = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: prof.nextRecord,
      correct: false,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: 1,
      now: now + 2000
    });
    expect(isExerciseDue(missed.nextRecord, now + 2000)).toBe(true);
    expect(isExerciseMistake(missed.nextRecord)).toBe(true);

    // Recovering with 2+ clean attempts clears it from the Mistake Notebook
    const rec1 = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: missed.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      currentCombo: 0,
      now: now + 3000
    });
    const rec2 = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: rec1.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'mastery',
      currentCombo: 1,
      now: now + 4000
    });
    expect(rec2.nextLevel).toBe('mastered');
    expect(isExerciseMistake(rec2.nextRecord)).toBe(false);

    // Campaign mode lock + non-false all_mastered recommendation
    const twoStageCourse: CourseData = {
      courseId: 'c2',
      defaultLocale: 'de',
      shortLabel: { de: 'C2' },
      title: { de: 'C2' },
      subtitle: { de: 'C2' },
      chapters: [
        { key: 'Ch. 1', label: { de: 'Ch 1' } },
        { key: 'Ch. 2', label: { de: 'Ch 2' } }
      ],
      chapterStages: [
        {
          id: 's1',
          key: 'Ch. 1',
          chapterPrefixes: ['1'],
          shortTitle: { de: 'S1' },
          label: { de: 'S1' },
          starterCardIds: ['a1', 'a2'],
          theoremIds: ['t1']
        },
        {
          id: 's2',
          key: 'Ch. 2',
          chapterPrefixes: ['2'],
          shortTitle: { de: 'S2' },
          label: { de: 'S2' },
          starterCardIds: [],
          theoremIds: ['t2']
        }
      ],
      cards: [
        { id: 'a1', category: 'axiom', chapterRef: '1.1', isStarter: true, text: { de: { title: 'A1', shortDesc: '', intuition: '' } } },
        { id: 'a2', category: 'axiom', chapterRef: '1.2', isStarter: true, text: { de: { title: 'A2', shortDesc: '', intuition: '' } } },
        { id: 't1', category: 'theorem', chapterRef: '1.3', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } },
        { id: 't2', category: 'theorem', chapterRef: '2.1', isStarter: false, text: { de: { title: 'T2', shortDesc: '', intuition: '' } } }
      ],
      recipes: [
        { id: 'r1', inputs: ['a1', 'a2'], outputCardId: 't1', reactionExplanation: { de: '' } },
        { id: 'r2', inputs: ['a1', 'a2'], outputCardId: 't2', reactionExplanation: { de: '' } }
      ],
      nearMisses: [],
      bosses: [],
      exercises: [{ ...sampleExercise, id: 'e1', stageId: 's1' }]
    };

    // t2 is in stage 1 (locked in campaign mode while highestUnlockedStageIndex = 0)
    expect(
      getTheoremNodeStatus('t2', twoStageCourse, new Set(['a1', 'a2']), {}, new Set(), false, 0)
    ).toBe('locked');
    expect(
      getTheoremNodeStatus('t2', twoStageCourse, new Set(['a1', 'a2']), {}, new Set(), true, 0)
    ).toBe('craftable');

    // All theorems unlocked, 0 exercises attempted -> should NOT recommend all_mastered
    const summary = computeCourseMasterySummary(
      twoStageCourse,
      {
        unlockedIds: ['a1', 'a2', 't1', 't2'],
        defeatedBossIds: [],
        solvedExerciseIds: [],
        sandboxMode: false,
        exerciseMastery: {},
        cardRecall: {},
        xp: 0,
        comboStreak: 0,
        bestCombo: 0,
        dailyActivity: {},
        examHistory: []
      },
      now
    );
    expect(summary.recommendedNext.kind).toBe('practice_stage');
  });

  it('uses monotonic SM-2 flashcard intervals so good after easy never shrinks intervalDays', () => {
    let t = 1_700_000_000_000;
    let rec = undefined;
    for (let i = 0; i < 5; i++) {
      rec = evaluateCardRecall(rec, 'easy', t).nextRecord;
      t = rec.nextReviewAt;
    }
    const afterEasy = rec!;
    expect(afterEasy.intervalDays).toBeGreaterThanOrEqual(15);
    expect(afterEasy.easeFactor).toBeGreaterThan(2.5);

    // Early (<50% elapsed) practice does not inflate intervalDays or easeFactor
    const earlyCheck = evaluateCardRecall(afterEasy, 'easy', afterEasy.lastReviewedAt + 1000).nextRecord;
    expect(earlyCheck.intervalDays).toBe(afterEasy.intervalDays);
    expect(earlyCheck.easeFactor).toBe(afterEasy.easeFactor);

    const afterGood = evaluateCardRecall(afterEasy, 'good', afterEasy.nextReviewAt).nextRecord;
    expect(afterGood.intervalDays).toBeGreaterThanOrEqual(afterEasy.intervalDays);

    const afterAgain = evaluateCardRecall(afterGood, 'again', afterGood.nextReviewAt).nextRecord;
    expect(afterAgain.intervalDays).toBe(0);
    expect(afterAgain.streak).toBe(0);
  });

  it('enforces Faded Proof Ladder mastery caps and effort-gate bypass caps', () => {
    const guidedEx: PracticeExercise = { ...sampleExercise, id: 'gp_1', kind: 'guided_proof' };
    const scaffolded = evaluateExerciseAttempt({
      exercise: guidedEx,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      guidedTier: 'scaffolded',
      currentCombo: 0
    });
    expect(scaffolded.nextLevel).toBe('familiar');

    const faded = evaluateExerciseAttempt({
      exercise: guidedEx,
      prevRecord: scaffolded.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      guidedTier: 'faded',
      currentCombo: 1
    });
    expect(faded.nextLevel).toBe('proficient');

    const blank = evaluateExerciseAttempt({
      exercise: guidedEx,
      prevRecord: faded.nextRecord,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      guidedTier: 'blank_page',
      currentCombo: 2
    });
    expect(blank.nextLevel).toBe('mastered');

    const bypassed = evaluateExerciseAttempt({
      exercise: sampleExercise,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      confidence: 'easy',
      effortBypassed: true,
      currentCombo: 0
    });
    expect(bypassed.nextRecord.confidence).toBe('good');
    expect(bypassed.nextLevel).toBe('familiar');
  });

  it('does not inflate readiness grade when detailsLoaded is false and skips catalyst cards in upcoming reviews', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = 1_700_000_000_000;
    const shellCourse: CourseData = {
      courseId: 'shell',
      defaultLocale: 'de',
      detailsLoaded: false,
      shortLabel: { de: 'Shell' },
      title: { de: 'Shell' },
      subtitle: { de: 'Shell' },
      chapters: [{ key: 'Ch. 1', label: { de: 'Ch 1' } }],
      chapterStages: [
        {
          id: 's1',
          key: 'Ch. 1',
          chapterPrefixes: ['1'],
          shortTitle: { de: 'S1' },
          label: { de: 'S1' },
          starterCardIds: ['cat_1'],
          theoremIds: ['t1']
        }
      ],
      cards: [
        { id: 'cat_1', category: 'catalyst', chapterRef: '1.0', isStarter: true, text: { de: { title: 'Cat', shortDesc: '', intuition: '' } } },
        { id: 't1', category: 'theorem', chapterRef: '1.1', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } }
      ],
      recipes: [],
      nearMisses: [],
      bosses: [],
      exercises: []
    };
    const emptyProgress: CourseProgressState = {
      unlockedIds: ['cat_1'],
      defeatedBossIds: [],
      solvedExerciseIds: [],
      sandboxMode: false,
      exerciseMastery: {},
      cardRecall: {
        cat_1: {
          streak: 0,
          intervalDays: 0,
          lastReviewedAt: now - dayMs,
          nextReviewAt: now - 1000,
          lastRating: 'again'
        }
      },
      xp: 0,
      comboStreak: 0,
      bestCombo: 0,
      dailyActivity: {},
      examHistory: []
    };

    const summary = computeCourseMasterySummary(shellCourse, emptyProgress, now);
    expect(summary.overallPct).toBe(0);
    expect(summary.swissGrade).toBe(1);

    const schedule = collectUpcomingReviewTimestamps([shellCourse], { shell: emptyProgress }, now);
    expect(schedule.dueNow).toBe(0);
    expect(schedule.upcomingTimestamps).toHaveLength(0);

    // Mastered exercise solved with hints or effortBypassed gets shorter review interval than clean easy
    const masteredPrev = {
      level: 'mastered' as const,
      attempts: 3,
      correctCount: 3,
      streak: 3,
      hintsUsed: 0,
      lastPracticedAt: now - 10 * dayMs,
      nextReviewAt: now - 1000
    };
    const cleanReview = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: masteredPrev,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      confidence: 'easy',
      currentCombo: 0,
      now
    });
    const hintedReview = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: masteredPrev,
      correct: true,
      hintsUsed: 2,
      mode: 'practice',
      confidence: 'easy',
      currentCombo: 0,
      now
    });
    expect(hintedReview.nextRecord.nextReviewAt).toBeLessThan(cleanReview.nextRecord.nextReviewAt);
  });

  it('caps blank_page guided proof with Good confidence at proficient instead of mastered', () => {
    const guidedEx: PracticeExercise = { ...sampleExercise, kind: 'guided_proof' };
    const res = evaluateExerciseAttempt({
      exercise: guidedEx,
      prevRecord: undefined,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      guidedTier: 'blank_page',
      confidence: 'good',
      currentCombo: 0,
      now: 1_700_000_000_000
    });
    expect(res.nextLevel).toBe('proficient');
  });

  it('preserves SM-2 interval and combo/streak on early reviews of mastered exercises', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const t0 = 1_700_000_000_000;
    const prev: ExerciseMasteryRecord = {
      level: 'mastered',
      attempts: 3,
      correctCount: 3,
      streak: 3,
      hintsUsed: 0,
      lastPracticedAt: t0,
      nextReviewAt: t0 + 30 * dayMs,
      easeFactor: 2.5
    };
    const early = evaluateExerciseAttempt({
      exercise: sampleExercise,
      prevRecord: prev,
      correct: true,
      hintsUsed: 0,
      mode: 'practice',
      confidence: 'easy',
      currentCombo: 2,
      now: t0 + 10 * dayMs
    });
    expect(early.xpEarned).toBe(0);
    expect(early.nextCombo).toBe(2);
    expect(early.nextRecord.streak).toBe(3);
    expect(early.nextRecord.lastPracticedAt).toBe(t0);
    expect(early.nextRecord.nextReviewAt).toBe(t0 + 30 * dayMs);
  });
});
