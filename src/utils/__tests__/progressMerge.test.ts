import { describe, expect, it } from 'vitest';
import type { CourseData, CourseProgressState } from '../../types';
import { sanitizeCourseProgress } from '../progress';
import {
  computeProgressFingerprint,
  mergeAllProgress,
  mergeCourseProgress
} from '../sync/progressMerge';

const mockCourse = {
  courseId: 'trivial_test_v1',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test' },
  subtitle: { de: 'Sub' },
  chapters: [],
  chapterStages: [
    {
      id: 'st1',
      key: 'ch1',
      shortTitle: { de: 'Ch 1' },
      label: { de: 'Ch 1' },
      chapterPrefixes: ['Ch. 1'],
      starterCardIds: ['a'],
      theoremIds: ['t1', 't2']
    }
  ],
  cards: [
    { id: 'a', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'A', shortDesc: '', intuition: '' } } },
    { id: 't1', chapterRef: '1.2', category: 'theorem', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } },
    { id: 't2', chapterRef: '1.3', category: 'theorem', isStarter: false, text: { de: { title: 'T2', shortDesc: '', intuition: '' } } }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [
    { id: 'b1', tier: 1, title: { de: 'B1' }, requiredTheoremIds: ['t1'] },
    { id: 'b2', tier: 2, title: { de: 'B2' }, requiredTheoremIds: ['t2'] }
  ],
  exercises: [
    { id: 'ex1', stageId: 'st1', difficulty: 'warmup', kind: 'guided_proof', relatedCardIds: ['t1'], title: { de: 'E1' }, prompt: { de: '' }, hints: [], solution: { de: '' } },
    { id: 'ex2', stageId: 'st1', difficulty: 'standard', kind: 'self_check', relatedCardIds: ['t2'], title: { de: 'E2' }, prompt: { de: '' }, hints: [], solution: { de: '' } }
  ]
} as unknown as CourseData;

function baseProgress(overrides: Partial<CourseProgressState> = {}): CourseProgressState {
  return {
    unlockedIds: ['a'],
    defeatedBossIds: [],
    solvedExerciseIds: [],
    sandboxMode: false,
    exerciseMastery: {},
    cardRecall: {},
    solvedCounterexampleKeys: [],
    missedCounterexampleKeys: [],
    guidedTierByExercise: {},
    misconceptionLog: {},
    completedVisualChallenges: [],
    semesterWeek: null,
    xp: 0,
    comboStreak: 0,
    bestCombo: 0,
    dailyActivity: {},
    examHistory: [],
    updatedAt: 1000,
    ...overrides
  };
}

describe('progressMerge CRDT / LWW engine', () => {
  it('is commutative and idempotent across disjoint devices', () => {
    const laptop = baseProgress({
      unlockedIds: ['a', 't1'],
      defeatedBossIds: ['b1'],
      solvedExerciseIds: ['ex1'],
      guidedTierByExercise: { ex1: 'faded' },
      completedVisualChallenges: ['eps_n:ch1'],
      xp: 120,
      bestCombo: 3,
      comboStreak: 2,
      dailyActivity: { '2026-12-27': { xp: 120, solved: 2 } },
      exerciseMastery: {
        ex1: {
          level: 'familiar',
          attempts: 1,
          correctCount: 1,
          streak: 1,
          hintsUsed: 0,
          lastPracticedAt: 2000,
          nextReviewAt: 5000
        }
      },
      updatedAt: 2000
    });

    const tablet = baseProgress({
      unlockedIds: ['a', 't2'],
      defeatedBossIds: ['b2'],
      solvedExerciseIds: ['ex2'],
      guidedTierByExercise: { ex1: 'blank_page', ex2: 'scaffolded' },
      completedVisualChallenges: ['linmap_2d:ch1'],
      xp: 200,
      bestCombo: 5,
      comboStreak: 4,
      dailyActivity: { '2026-12-28': { xp: 200, solved: 3 } },
      exerciseMastery: {
        ex1: {
          level: 'mastered',
          attempts: 2,
          correctCount: 2,
          streak: 2,
          hintsUsed: 0,
          lastPracticedAt: 4000,
          nextReviewAt: 9000
        },
        ex2: {
          level: 'proficient',
          attempts: 1,
          correctCount: 1,
          streak: 1,
          hintsUsed: 0,
          lastPracticedAt: 3500,
          nextReviewAt: 8000
        }
      },
      updatedAt: 4000
    });

    const ab = mergeCourseProgress(mockCourse, laptop, tablet);
    const ba = mergeCourseProgress(mockCourse, tablet, laptop);

    expect(ab.unlockedIds.sort()).toEqual(['a', 't1', 't2']);
    expect(ab.defeatedBossIds.sort()).toEqual(['b1', 'b2']);
    expect(ab.solvedExerciseIds.sort()).toEqual(['ex1', 'ex2']);
    expect(ab.completedVisualChallenges?.sort()).toEqual(['eps_n:ch1', 'linmap_2d:ch1']);
    expect(ab.guidedTierByExercise?.ex1).toBe('blank_page');
    expect(ab.exerciseMastery.ex1.level).toBe('mastered');
    expect(ab.xp).toBe(320); // 120 (day 27) + 200 (day 28) preserved!
    expect(ab.bestCombo).toBe(5);
    expect(ab.comboStreak).toBe(4); // Newer device (4000 > 2000)

    // Commutativity: semantic fingerprints match identically regardless of order
    expect(
      computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: ab }, 'de')
    ).toBe(
      computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: ba }, 'de')
    );

    // Idempotency: merging merged state with itself yields identical fingerprint
    const abab = mergeCourseProgress(mockCourse, ab, ab);
    expect(
      computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: abab }, 'de')
    ).toBe(
      computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: ab }, 'de')
    );
  });

  it('honors resetAt tombstones so explicit resets are never resurrected by stale devices', () => {
    const staleDevice = baseProgress({
      unlockedIds: ['a', 't1', 't2'],
      solvedExerciseIds: ['ex1'],
      xp: 500,
      updatedAt: 5000
    });
    const resetDevice = baseProgress({
      unlockedIds: ['a'],
      solvedExerciseIds: [],
      xp: 0,
      updatedAt: 9000,
      resetAt: 9000
    });

    const merged1 = mergeCourseProgress(mockCourse, staleDevice, resetDevice);
    expect(merged1.unlockedIds).toEqual(['a']);
    expect(merged1.xp).toBe(0);
    expect(merged1.resetAt).toBe(9000);

    // Post-reset progress on another device with newer timestamp beats the older reset
    const freshWork = baseProgress({
      unlockedIds: ['a', 't1'],
      xp: 60,
      dailyActivity: { '2026-12-29': { xp: 60, solved: 1 } },
      updatedAt: 12_000,
      resetAt: 9000
    });
    const merged2 = mergeCourseProgress(mockCourse, resetDevice, freshWork);
    expect(merged2.unlockedIds.sort()).toEqual(['a', 't1']);
    expect(merged2.xp).toBe(60);
  });

  it('preserves baseline XP that predates dailyActivity tracking', () => {
    const a = baseProgress({
      xp: 500, // 400 baseline + 100 on day 1
      dailyActivity: { '2026-12-27': { xp: 100, solved: 1 } },
      updatedAt: 2000
    });
    const b = baseProgress({
      xp: 450, // 400 baseline + 50 on day 2
      dailyActivity: { '2026-12-28': { xp: 50, solved: 1 } },
      updatedAt: 3000
    });
    const merged = mergeCourseProgress(mockCourse, a, b);
    expect(merged.xp).toBe(550); // 400 baseline + 100 + 50
  });

  it('ignores updatedAt noise in computeProgressFingerprint and resolves locale by recency', () => {
    const p1 = baseProgress({ unlockedIds: ['a', 't1'], xp: 100, updatedAt: 1000 });
    const p2 = baseProgress({ unlockedIds: ['a', 't1'], xp: 100, updatedAt: 999_999 });
    expect(
      computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: p1 }, 'de')
    ).toBe(
      computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: p2 }, 'de')
    );

    const all = mergeAllProgress({
      courses: [mockCourse],
      localByCourse: { [mockCourse.courseId]: p1 },
      localLocale: 'de',
      remoteByCourse: { [mockCourse.courseId]: p2 },
      remoteLocale: 'en'
    });
    expect(all.mergedLocale).toBe('en');
  });

  it('prefers explicit localeUpdatedAt over newer push-time remoteExportedAt and falls back to course timestamps for legacy backups', () => {
    const localCourse = baseProgress({ unlockedIds: ['a', 't1'], updatedAt: 5000 });
    const remoteCourse = baseProgress({ unlockedIds: ['a', 't1'], updatedAt: 3000 });

    // 1. Explicit localLocaleUpdatedAt > remoteLocaleUpdatedAt wins even when remoteExportedAt is much newer
    const explicitLocalWins = mergeAllProgress({
      courses: [mockCourse],
      localByCourse: { [mockCourse.courseId]: localCourse },
      localLocale: 'fr',
      localLocaleUpdatedAt: 6000,
      remoteByCourse: { [mockCourse.courseId]: remoteCourse },
      remoteLocale: 'en',
      remoteLocaleUpdatedAt: 4000,
      remoteExportedAt: '2099-01-01T00:00:00.000Z'
    });
    expect(explicitLocalWins.mergedLocale).toBe('fr');
    expect(explicitLocalWins.mergedLocaleUpdatedAt).toBe(6000);

    // 2. Explicit remoteLocaleUpdatedAt > localLocaleUpdatedAt wins
    const explicitRemoteWins = mergeAllProgress({
      courses: [mockCourse],
      localByCourse: { [mockCourse.courseId]: localCourse },
      localLocale: 'fr',
      localLocaleUpdatedAt: 6000,
      remoteByCourse: { [mockCourse.courseId]: remoteCourse },
      remoteLocale: 'it',
      remoteLocaleUpdatedAt: 8000,
      remoteExportedAt: '2099-01-01T00:00:00.000Z'
    });
    expect(explicitRemoteWins.mergedLocale).toBe('it');
    expect(explicitRemoteWins.mergedLocaleUpdatedAt).toBe(8000);

    // 3. Legacy remote backup (no localeUpdatedAt): compares actual course updatedAt (5000 vs 3000), NOT push-time remoteExportedAt
    const legacyCompare = mergeAllProgress({
      courses: [mockCourse],
      localByCourse: { [mockCourse.courseId]: localCourse },
      localLocale: 'fr',
      remoteByCourse: { [mockCourse.courseId]: remoteCourse },
      remoteLocale: 'en',
      remoteExportedAt: '2099-01-01T00:00:00.000Z'
    });
    expect(legacyCompare.mergedLocale).toBe('fr');
  });

  it('preserves and deterministically merges unknown future courseId entries across devices', () => {
    const localCourse = baseProgress({ unlockedIds: ['a', 't1'], xp: 100, updatedAt: 2000 });
    const remoteCourse = baseProgress({ unlockedIds: ['a', 't1'], xp: 100, updatedAt: 2000 });

    const remoteFutureA = { unlockedIds: ['f1'], xp: 300, updatedAt: 5000 };
    const localFutureA = { unlockedIds: ['f1'], xp: 200, updatedAt: 3000 };
    const localFutureB = { unlockedIds: ['g1'], xp: 50, updatedAt: 4000 };

    const ab = mergeAllProgress({
      courses: [mockCourse],
      localByCourse: { [mockCourse.courseId]: localCourse },
      localUnknownCourses: { trivial_future_a: localFutureA, trivial_future_b: localFutureB },
      localLocale: 'de',
      remoteByCourse: { [mockCourse.courseId]: remoteCourse },
      remoteUnknownCourses: { trivial_future_a: remoteFutureA },
      remoteLocale: 'de'
    });

    const ba = mergeAllProgress({
      courses: [mockCourse],
      localByCourse: { [mockCourse.courseId]: remoteCourse },
      localUnknownCourses: { trivial_future_a: remoteFutureA },
      localLocale: 'de',
      remoteByCourse: { [mockCourse.courseId]: localCourse },
      remoteUnknownCourses: { trivial_future_a: localFutureA, trivial_future_b: localFutureB },
      remoteLocale: 'de'
    });

    expect(ab.mergedUnknownCourses).toEqual({
      trivial_future_a: remoteFutureA,
      trivial_future_b: localFutureB
    });
    expect(ab.changedLocally).toBe(true);
    expect(ab.needsPush).toBe(true);
    expect(ab.mergedFingerprint).toBe(ba.mergedFingerprint);

    // Fingerprint detects remote-only unknown course addition and ignores updatedAt noise
    const fpWithout = computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: localCourse }, 'de');
    const fpWith = computeProgressFingerprint(
      [mockCourse],
      { [mockCourse.courseId]: localCourse },
      'de',
      { trivial_future_a: remoteFutureA }
    );
    const fpWithDifferentUpdatedAt = computeProgressFingerprint(
      [mockCourse],
      { [mockCourse.courseId]: localCourse },
      'de',
      { trivial_future_a: { ...remoteFutureA, updatedAt: 999_999 } }
    );
    expect(fpWith).not.toBe(fpWithout);
    expect(fpWith).toBe(fpWithDifferentUpdatedAt);
  });

  it('keeps flashcardStageByCard strictly commutative when cardRecall records are tied', () => {
    const sharedRecall = {
      streak: 2,
      intervalDays: 6,
      lastReviewedAt: 10_000,
      nextReviewAt: 60_000,
      easeFactor: 2.5,
      lastRating: 'good' as const
    };
    const a = baseProgress({
      cardRecall: { t1: sharedRecall },
      flashcardStageByCard: { t1: 2 }
    });
    const b = baseProgress({
      cardRecall: { t1: sharedRecall },
      flashcardStageByCard: { t1: 4 }
    });
    const ab = mergeCourseProgress(mockCourse, a, b);
    const ba = mergeCourseProgress(mockCourse, b, a);
    expect(ab.flashcardStageByCard?.t1).toBe(4);
    expect(ba.flashcardStageByCard?.t1).toBe(4);
  });

  it('never lets a v2 backup backfill demote a v3/v4 mastered record and keeps v2 fingerprints deterministic', () => {
    const v2ParsedA = sanitizeCourseProgress(
      mockCourse,
      { unlockedIds: ['a', 't1'], solvedExerciseIds: ['ex1'] },
      100_000
    );
    const v2ParsedB = sanitizeCourseProgress(
      mockCourse,
      { unlockedIds: ['a', 't1'], solvedExerciseIds: ['ex1'] },
      999_999
    );
    const { locale: _la, ...v2StateA } = v2ParsedA;
    const { locale: _lb, ...v2StateB } = v2ParsedB;

    const fpA = computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: v2StateA }, 'de');
    const fpB = computeProgressFingerprint([mockCourse], { [mockCourse.courseId]: v2StateB }, 'de');
    expect(fpA).toBe(fpB);

    const v4Mastered = baseProgress({
      unlockedIds: ['a', 't1'],
      solvedExerciseIds: ['ex1'],
      exerciseMastery: {
        ex1: {
          level: 'mastered',
          attempts: 4,
          correctCount: 4,
          streak: 4,
          hintsUsed: 0,
          lastPracticedAt: 50_000,
          nextReviewAt: 150_000
        }
      },
      updatedAt: 50_000
    });

    const merged = mergeCourseProgress(mockCourse, v4Mastered, v2StateA);
    expect(merged.exerciseMastery.ex1.level).toBe('mastered');
    expect(merged.exerciseMastery.ex1.attempts).toBe(4);
  });
});
