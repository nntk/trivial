import { describe, expect, it } from 'vitest';
import type { CourseData } from '../../types';
import {
  UNKNOWN_COURSES_STORAGE_KEY,
  createEmptyCourseProgress,
  exportAllProgressJson,
  loadCourseProgress,
  parseImportedProgressJson,
  sanitizeCourseProgress,
  saveUnknownCoursesProgress
} from '../progress';

const courseFixture: CourseData = {
  courseId: 'trivial_test_v1',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test' },
  subtitle: { de: 'Test' },
  chapters: [{ key: 'Ch. 1', label: { de: 'Ch. 1' } }],
  chapterStages: [
    {
      id: 's1',
      key: 'Ch. 1',
      chapterPrefixes: ['1.'],
      shortTitle: { de: 'Ch. 1' },
      label: { de: 'Ch. 1' },
      starterCardIds: ['ax1'],
      theoremIds: ['thm1']
    }
  ],
  cards: [
    { id: 'ax1', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'A1', shortDesc: '', intuition: '' } } },
    { id: 'thm1', chapterRef: '1.2', category: 'theorem', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: [
    {
      id: 'ex1',
      stageId: 's1',
      difficulty: 'warmup',
      kind: 'true_false',
      relatedCardIds: ['thm1'],
      title: { de: 'Ex 1' },
      prompt: { de: 'P' },
      correctBool: true,
      hints: [],
      solution: { de: 'S' }
    }
  ]
};

describe('progress persistence & pure backup round-trip', () => {
  it('migrates v2 solvedExerciseIds into familiar mastery records', () => {
    const sanitized = sanitizeCourseProgress(courseFixture, {
      unlockedIds: ['ax1', 'thm1'],
      solvedExerciseIds: ['ex1']
    });
    expect(sanitized.exerciseMastery['ex1']?.level).toBe('familiar');
    expect(sanitized.xp).toBeGreaterThan(0);
  });

  it('round-trips export and pure import without requiring localStorage', () => {
    const state = {
      ...createEmptyCourseProgress(courseFixture, true),
      unlockedIds: ['ax1', 'thm1'],
      xp: 250,
      bestCombo: 4
    };
    const json = exportAllProgressJson([courseFixture], { [courseFixture.courseId]: state }, 'en');
    const imported = parseImportedProgressJson(json, [courseFixture]);
    expect(imported).not.toBeNull();
    expect(imported?.locale).toBe('en');
    expect(imported?.progressByCourse[courseFixture.courseId].xp).toBe(250);
    expect(imported?.progressByCourse[courseFixture.courseId].unlockedIds).toContain('thm1');
  });

  it('rejects malformed backup JSON cleanly', () => {
    expect(parseImportedProgressJson('{bad json', [courseFixture])).toBeNull();
    expect(parseImportedProgressJson('{}', [courseFixture])).toBeNull();
    expect(parseImportedProgressJson('[]', [courseFixture])).toBeNull();
  });

  it('blocks prototype-key allowlist bypasses and sanitizes adversarial backup payloads', () => {
    const adversarial = JSON.parse(
      '{"unlockedIds":["toString","constructor","__proto__","thm1"],"dailyActivity":{"__proto__":{"xp":999,"solved":9},"bad-key":{"xp":5,"solved":1},"2026-05-10":{"xp":-5,"solved":2}},"examHistory":[{"timestamp":100,"mode":"mock","correct":-2,"total":5,"xpEarned":-10,"swissGrade":999,"evil":"drop"}],"cardRecall":{"ax1":{"streak":-3,"intervalDays":-7,"lastRating":"good"}}}'
    );
    const sanitized = sanitizeCourseProgress(courseFixture, adversarial, 1000);
    expect(sanitized.unlockedIds).not.toContain('toString');
    expect(sanitized.unlockedIds).not.toContain('constructor');
    expect(sanitized.unlockedIds).not.toContain('__proto__');
    expect(sanitized.unlockedIds).toContain('thm1');

    expect(Object.keys(sanitized.dailyActivity)).toEqual(['2026-05-10']);
    expect(sanitized.dailyActivity['2026-05-10']).toEqual({ xp: 0, solved: 2 });

    expect(sanitized.examHistory).toHaveLength(1);
    expect(sanitized.examHistory[0].correct).toBe(0);
    expect(sanitized.examHistory[0].xpEarned).toBe(0);
    expect(sanitized.examHistory[0].swissGrade).toBe(6);
    expect('evil' in sanitized.examHistory[0]).toBe(false);

    expect(sanitized.cardRecall?.['ax1']?.streak).toBe(0);
    expect(sanitized.cardRecall?.['ax1']?.intervalDays).toBe(0);
  });

  it('rejects impossible calendar dates, out-of-range timestamps, inconsistent counts, and unsupported versions', () => {
    const bad = {
      exerciseMastery: {
        ex1: {
          level: 'proficient',
          attempts: 2,
          correctCount: 99,
          streak: 50,
          lastPracticedAt: 1e20,
          nextReviewAt: 1e20
        }
      },
      dailyActivity: {
        '9999-99-99': { xp: 500, solved: 5 },
        '2026-02-30': { xp: 100, solved: 1 },
        '2026-02-28': { xp: 40, solved: 2 }
      },
      examHistory: [
        {
          timestamp: 1e20,
          mode: 'mock',
          correct: 10,
          total: 4,
          xpEarned: 50,
          pointsEarned: 99,
          pointsMax: 16
        }
      ]
    };
    const sanitized = sanitizeCourseProgress(courseFixture, bad, 5000);
    expect(sanitized.exerciseMastery.ex1.correctCount).toBe(2);
    expect(sanitized.exerciseMastery.ex1.streak).toBe(2);
    expect(sanitized.exerciseMastery.ex1.lastPracticedAt).toBe(5000);
    expect(sanitized.exerciseMastery.ex1.nextReviewAt).toBe(5000);
    expect(Object.keys(sanitized.dailyActivity)).toEqual(['2026-02-28']);
    expect(sanitized.examHistory[0].correct).toBe(4);
    expect(sanitized.examHistory[0].pointsEarned).toBe(16);
    expect(sanitized.examHistory[0].timestamp).toBe(5000);

    const futureBackup = JSON.stringify({ version: 99, courses: { trivial_test_v1: {} } });
    expect(parseImportedProgressJson(futureBackup, [courseFixture])).toBeNull();
  });

  it('preserves defeatedBossIds and solvedExerciseIds while lazy detailsLoaded is false', () => {
    const partialCourse: CourseData = {
      ...courseFixture,
      bosses: [],
      exercises: [],
      detailsLoaded: false
    };
    const sanitized = sanitizeCourseProgress(partialCourse, {
      unlockedIds: ['ax1', 'thm1'],
      defeatedBossIds: ['la_boss_1', 'ana_boss_2'],
      solvedExerciseIds: ['ex1'],
      guidedTierByExercise: { ex1: 'faded' },
      missedCounterexampleKeys: ['ce_1:h1']
    });
    expect(sanitized.defeatedBossIds).toEqual(['la_boss_1', 'ana_boss_2']);
    expect(sanitized.solvedExerciseIds).toEqual(['ex1']);
    expect(sanitized.guidedTierByExercise).toEqual({ ex1: 'faded' });
    expect(sanitized.missedCounterexampleKeys).toEqual(['ce_1:h1']);
  });

  it('migrates v3 backups to v4 and sanitizes pedagogical redesign progress fields', () => {
    const raw = {
      unlockedIds: ['ax1', 'thm1'],
      misconceptionLog: {
        quantifier_order: { count: 3, lastSeenAt: 1000, recentSourceIds: ['ex1', 'ex1', ''] },
        bad_tag: { count: 99, lastSeenAt: 1000, recentSourceIds: [] }
      },
      flashcardStageByCard: { ax1: 4, thm1: 99, unknown: 2 },
      guidedTierByExercise: { ex1: 'blank_page', bad_ex: 'faded', __proto__: 'faded' },
      completedVisualChallenges: ['eps_n:ch1', 'eps_n:ch1', ''],
      semesterWeek: 5
    };
    const sanitized = sanitizeCourseProgress(courseFixture, raw, 2000);
    expect(sanitized.misconceptionLog).toEqual({
      quantifier_order: { count: 3, lastSeenAt: 1000, recentSourceIds: ['ex1'] }
    });
    expect(sanitized.flashcardStageByCard).toEqual({ ax1: 4 });
    expect(sanitized.guidedTierByExercise).toEqual({ ex1: 'blank_page' });
    expect(sanitized.completedVisualChallenges).toEqual(['eps_n:ch1']);
    expect(sanitized.semesterWeek).toBe(5);

    const v3Backup = JSON.stringify({ version: 3, courses: { trivial_test_v1: raw } });
    const importedV3 = parseImportedProgressJson(v3Backup, [courseFixture]);
    expect(importedV3).not.toBeNull();
    expect(importedV3?.progressByCourse.trivial_test_v1.semesterWeek).toBe(5);

    const badWeek = sanitizeCourseProgress(courseFixture, { semesterWeek: 99 }, 2000);
    expect(badWeek.semesterWeek).toBeNull();
  });

  it('preserves unrecognized future courses across backup round-trip and hydrates them on upgrade', () => {
    const knownState = {
      ...createEmptyCourseProgress(courseFixture, false),
      unlockedIds: ['ax1', 'thm1'],
      xp: 120
    };
    const futureRaw = {
      unlockedIds: ['ax1', 'thm1'],
      xp: 480,
      updatedAt: 9000
    };
    const backupWithUnknown = JSON.stringify({
      version: 4,
      exportedAt: '2026-12-29T12:00:00.000Z',
      locale: 'en',
      courses: {
        [courseFixture.courseId]: knownState,
        trivial_future_v1: futureRaw,
        __proto__: { evil: true },
        'bad key!': { xp: 10 }
      }
    });

    const parsed = parseImportedProgressJson(backupWithUnknown, [courseFixture]);
    expect(parsed).not.toBeNull();
    expect(parsed?.unknownCourses).toEqual({ trivial_future_v1: futureRaw });

    const reExported = exportAllProgressJson(
      [courseFixture],
      parsed!.progressByCourse,
      'en',
      undefined,
      parsed?.unknownCourses
    );
    const reparsedRaw = JSON.parse(reExported) as { courses: Record<string, { xp?: number }> };
    expect(reparsedRaw.courses[courseFixture.courseId]?.xp).toBe(120);
    expect(reparsedRaw.courses.trivial_future_v1?.xp).toBe(480);

    // Upgrade hydration: once the client loads a course matching a preserved unknown ID, loadCourseProgress recovers it
    const store = new Map<string, string>();
    const prevStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: () => null,
      length: 0
    } as Storage;

    try {
      saveUnknownCoursesProgress({ trivial_future_v1: futureRaw });
      expect(store.has(UNKNOWN_COURSES_STORAGE_KEY)).toBe(true);
      const upgradedCourse: CourseData = { ...courseFixture, courseId: 'trivial_future_v1' };
      const hydrated = loadCourseProgress(upgradedCourse);
      expect(hydrated.xp).toBe(480);
      expect(hydrated.unlockedIds).toContain('thm1');
    } finally {
      if (prevStorage !== undefined) {
        (globalThis as unknown as { localStorage: Storage }).localStorage = prevStorage;
      }
    }
  });

  it('backfills v2 solvedExerciseIds with deterministic legacy timestamps that never overwrite v3/v4 records', () => {
    const v2Raw = {
      unlockedIds: ['ax1', 'thm1'],
      solvedExerciseIds: ['ex1']
    };
    const a = sanitizeCourseProgress(courseFixture, v2Raw, 100_000);
    const b = sanitizeCourseProgress(courseFixture, v2Raw, 999_999);
    expect(a.exerciseMastery.ex1.lastPracticedAt).toBe(0);
    expect(a.exerciseMastery.ex1.nextReviewAt).toBe(0);
    expect(a.exerciseMastery.ex1).toEqual(b.exerciseMastery.ex1);

    const withUpdatedAt = sanitizeCourseProgress(
      courseFixture,
      { ...v2Raw, updatedAt: 42_000 },
      999_999
    );
    expect(withUpdatedAt.exerciseMastery.ex1.lastPracticedAt).toBe(42_000);
    expect(withUpdatedAt.exerciseMastery.ex1.nextReviewAt).toBe(42_000);
  });
});
