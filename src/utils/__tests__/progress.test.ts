import { describe, expect, it } from 'vitest';
import type { CourseData } from '../../types';
import {
  createEmptyCourseProgress,
  exportAllProgressJson,
  parseImportedProgressJson,
  sanitizeCourseProgress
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
  });
});
