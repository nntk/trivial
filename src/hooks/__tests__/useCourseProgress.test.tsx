// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useCourseProgress } from '../useCourseProgress';
import type { CourseData } from '../../types';

const mockCourse: CourseData = {
  courseId: 'test_multi_tab_v1',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test' },
  subtitle: { de: 'Sub' },
  chapters: [{ key: 'Ch. 1', label: { de: 'Kap. 1' } }],
  chapterStages: [
    {
      id: 'st1',
      key: 'Ch. 1',
      chapterPrefixes: ['1'],
      shortTitle: { de: 'Kap. 1' },
      label: { de: 'Kapitel 1' },
      starterCardIds: ['a1'],
      theoremIds: ['t1', 't2']
    }
  ],
  cards: [
    {
      id: 'a1',
      chapterRef: '1.1',
      category: 'axiom',
      isStarter: true,
      text: { de: { title: 'A1', shortDesc: '', intuition: '' } }
    },
    {
      id: 't1',
      chapterRef: '1.2',
      category: 'theorem',
      isStarter: false,
      text: { de: { title: 'T1', shortDesc: '', intuition: '' } }
    },
    {
      id: 't2',
      chapterRef: '1.3',
      category: 'theorem',
      isStarter: false,
      text: { de: { title: 'T2', shortDesc: '', intuition: '' } }
    }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: []
};

describe('useCourseProgress multi-tab merge', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('merges incoming sibling-tab storage events instead of blindly overwriting local discoveries', () => {
    const { result } = renderHook(() =>
      useCourseProgress([mockCourse], mockCourse.courseId, mockCourse, undefined, true)
    );

    // Tab A discovers t1
    act(() => {
      result.current.recordDiscovery('t1', false);
    });
    expect(result.current.activeProgress.unlockedIds).toContain('t1');

    // Sibling Tab B writes a snapshot that only has t2 (not t1)
    localStorage.setItem(
      mockCourse.courseId,
      JSON.stringify({
        unlockedIds: ['a1', 't2'],
        defeatedBossIds: [],
        solvedExerciseIds: [],
        sandboxMode: false,
        exerciseMastery: {},
        xp: 25,
        comboStreak: 0,
        bestCombo: 0,
        dailyActivity: {},
        examHistory: [],
        updatedAt: Date.now() + 1000,
        locale: 'de'
      })
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: mockCourse.courseId,
          storageArea: window.localStorage
        })
      );
    });

    // Both t1 (local) and t2 (sibling tab) must survive the merge
    expect(result.current.activeProgress.unlockedIds).toContain('t1');
    expect(result.current.activeProgress.unlockedIds).toContain('t2');
  });

  it('keeps resetAt strictly monotonic even when local clock skews behind prior resetAt', () => {
    const futureTs = Date.now() + 300_000;
    localStorage.setItem(
      mockCourse.courseId,
      JSON.stringify({
        unlockedIds: ['a1', 't1'],
        defeatedBossIds: [],
        solvedExerciseIds: [],
        sandboxMode: false,
        exerciseMastery: {},
        xp: 25,
        comboStreak: 0,
        bestCombo: 0,
        dailyActivity: {},
        examHistory: [],
        updatedAt: futureTs,
        resetAt: futureTs,
        locale: 'de'
      })
    );

    const { result } = renderHook(() =>
      useCourseProgress([mockCourse], mockCourse.courseId, mockCourse, undefined, true)
    );

    act(() => {
      result.current.resetActiveCourse();
    });

    expect(result.current.activeProgress.resetAt).toBeGreaterThan(futureTs);
    expect(result.current.activeProgress.updatedAt).toBeGreaterThan(futureTs);
  });

  it('does not bounce-write back to localStorage when adopting a sibling-tab storage snapshot', () => {
    const { result } = renderHook(() =>
      useCourseProgress([mockCourse], mockCourse.courseId, mockCourse, undefined, true)
    );

    const siblingPayload = JSON.stringify({
      unlockedIds: ['a1', 't2'],
      defeatedBossIds: [],
      solvedExerciseIds: [],
      sandboxMode: false,
      exerciseMastery: {},
      xp: 25,
      comboStreak: 0,
      bestCombo: 0,
      dailyActivity: {},
      examHistory: [],
      updatedAt: Date.now() + 2000,
      locale: 'de'
    });
    localStorage.setItem(mockCourse.courseId, siblingPayload);

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: mockCourse.courseId,
          storageArea: window.localStorage
        })
      );
    });

    expect(result.current.activeProgress.unlockedIds).toContain('t2');
    const courseWrites = setItemSpy.mock.calls.filter(([k]) => k === mockCourse.courseId);
    expect(courseWrites.length).toBe(0);
    setItemSpy.mockRestore();
  });
});
