import { describe, expect, it } from 'vitest';
import type { CourseData, CourseProgressState } from '../../types';
import {
  buildTodaySessionQueue,
  clearAllTodaySessionSnapshots,
  getStagesForSemesterWeek,
  loadTodaySessionCompleted,
  loadTodaySessionSnapshot,
  markTodaySessionItemDone,
  saveTodaySessionCompleted,
  saveTodaySessionSnapshot,
  summarizeMisconceptions
} from '../studyCoach';

const fixtureCourse: CourseData = {
  courseId: 'test_coach',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test' },
  subtitle: { de: 'Test' },
  chapters: [{ key: 'Ch. 1', label: { de: 'Ch. 1' } }, { key: 'Ch. 2', label: { de: 'Ch. 2' } }],
  chapterStages: [
    {
      id: 's1',
      key: 'Ch. 1',
      chapterPrefixes: ['1.'],
      shortTitle: { de: 'Ch. 1' },
      label: { de: 'Ch. 1' },
      starterCardIds: ['a1', 'a1b'],
      theoremIds: ['t1'],
      semesterWeeks: [1, 2]
    },
    {
      id: 's2',
      key: 'Ch. 2',
      chapterPrefixes: ['2.'],
      shortTitle: { de: 'Ch. 2' },
      label: { de: 'Ch. 2' },
      starterCardIds: ['a2'],
      theoremIds: ['t2'],
      semesterWeeks: [5, 6]
    }
  ],
  cards: [
    { id: 'a1', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'A1', shortDesc: '', intuition: '' } } },
    { id: 'a1b', chapterRef: '1.1b', category: 'axiom', isStarter: true, text: { de: { title: 'A1b', shortDesc: '', intuition: '' } } },
    { id: 't1', chapterRef: '1.2', category: 'theorem', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } },
    { id: 'a2', chapterRef: '2.1', category: 'axiom', isStarter: true, text: { de: { title: 'A2', shortDesc: '', intuition: '' } } },
    { id: 't2', chapterRef: '2.2', category: 'theorem', isStarter: false, text: { de: { title: 'T2', shortDesc: '', intuition: '' } } }
  ],
  recipes: [
    { id: 'r0', inputs: ['a1', 'a1b'], outputCardId: 't1', reactionExplanation: { de: 'ok' } },
    { id: 'r1', inputs: ['a1', 'a2'], outputCardId: 't2', reactionExplanation: { de: 'ok' } }
  ],
  nearMisses: [],
  bosses: [],
  exercises: [
    {
      id: 'ex1',
      stageId: 's1',
      difficulty: 'standard',
      kind: 'guided_proof',
      relatedCardIds: ['t1'],
      misconceptionTag: 'quantifier_order',
      title: { de: 'Proof 1' },
      prompt: { de: 'P1' },
      hints: [],
      solution: { de: 'S1' }
    },
    {
      id: 'ex2',
      stageId: 's2',
      difficulty: 'exam',
      kind: 'self_check',
      relatedCardIds: ['t2'],
      title: { de: 'Proof 2' },
      prompt: { de: 'P2' },
      hints: [],
      solution: { de: 'S2' }
    }
  ],
  counterexampleDrills: [
    {
      id: 'ce1',
      courseId: 'test_coach',
      cardId: 't1',
      chapterRef: 'Ch. 1',
      theoremTitle: { de: 'Thm' },
      theoremStatement: { de: 'Stmt' },
      hypotheses: [
        {
          id: 'h1',
          hypothesisLabel: { de: 'H1' },
          prompt: { de: 'Pick' },
          misconceptionTag: 'quantifier_order',
          options: [
            { id: 'o1', text: { de: 'Right' }, isCorrect: true, explanation: { de: 'Ok' } },
            { id: 'o2', text: { de: 'Wrong' }, isCorrect: false, explanation: { de: 'No' } }
          ]
        }
      ]
    }
  ]
};

describe('studyCoach offline adaptive session planner', () => {
  it('filters stages by UZH semester week', () => {
    expect(getStagesForSemesterWeek(fixtureCourse, 2).map((s) => s.id)).toEqual(['s1']);
    expect(getStagesForSemesterWeek(fixtureCourse, 6).map((s) => s.id)).toEqual(['s1', 's2']);
    expect(getStagesForSemesterWeek(fixtureCourse, null).map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it('ranks misconceptions and builds balanced Today Session queue without leaking locked stages', () => {
    const progress: CourseProgressState = {
      unlockedIds: ['a1', 'a1b', 't1'],
      defeatedBossIds: [],
      solvedExerciseIds: [],
      solvedCounterexampleKeys: [],
      sandboxMode: false,
      exerciseMastery: {
        ex1: {
          level: 'attempted',
          attempts: 1,
          correctCount: 0,
          streak: 0,
          hintsUsed: 0,
          lastPracticedAt: 1000,
          nextReviewAt: 1000
        },
        ex2: {
          level: 'attempted',
          attempts: 1,
          correctCount: 0,
          streak: 0,
          hintsUsed: 0,
          lastPracticedAt: 1000,
          nextReviewAt: 1000
        }
      },
      cardRecall: {
        // a1b is weak (lastRating: 'again') but not currently due for Step 1 -> surfaced as Step 2 prereq_card
        a1b: {
          streak: 0,
          intervalDays: 1,
          lastReviewedAt: 1000,
          nextReviewAt: 999_999,
          lastRating: 'again'
        }
      },
      misconceptionLog: {
        quantifier_order: { count: 4, lastSeenAt: 2000, recentSourceIds: ['ex1'] },
        algebraic_bound: { count: 1, lastSeenAt: 3000, recentSourceIds: ['ex2'] }
      },
      semesterWeek: 2,
      xp: 0,
      comboStreak: 0,
      bestCombo: 0,
      dailyActivity: {},
      examHistory: []
    };

    const ranked = summarizeMisconceptions(fixtureCourse, progress.misconceptionLog);
    expect(ranked[0].tag).toBe('quantifier_order');
    expect(ranked[0].repairTarget).toEqual({ kind: 'exercise', id: 'ex1' });

    const plan = buildTodaySessionQueue({
      course: fixtureCourse,
      progress,
      locale: 'de',
      semesterWeek: 2,
      now: 5000
    });
    expect(plan.counts.flashcards).toBe(2);
    expect(plan.counts.prereqRepairs).toBe(1);
    expect(plan.counts.misconceptionChecks).toBe(1);
    expect(plan.counts.proofPractice).toBe(1);
    expect(plan.estimatedMinutes).toBeGreaterThan(0);

    // Locked-stage failed exercise (ex2 in s2) must never leak locked card a2 in Campaign Mode
    const lockedOnlyProgress: CourseProgressState = {
      ...progress,
      unlockedIds: ['a1', 'a1b'],
      exerciseMastery: { ex2: progress.exerciseMastery.ex2 },
      misconceptionLog: {}
    };
    const lockedPlan = buildTodaySessionQueue({
      course: fixtureCourse,
      progress: lockedOnlyProgress,
      locale: 'de',
      semesterWeek: 2,
      now: 5000
    });
    expect(lockedPlan.counts.prereqRepairs).toBe(0);
    expect(lockedPlan.items.every((it) => it.kind === 'flashcard')).toBe(true);
  });

  it('prioritizes overdue reviewed flashcards, deduplicates Step 1 vs Step 2 cards, and gates counterexamples by unlocked cards', () => {
    const progress: CourseProgressState = {
      unlockedIds: ['a1', 't1', 'a2'],
      defeatedBossIds: [],
      solvedExerciseIds: ['ex1'],
      solvedCounterexampleKeys: [],
      sandboxMode: false,
      exerciseMastery: {
        ex1: {
          level: 'mastered',
          attempts: 3,
          correctCount: 3,
          streak: 3,
          hintsUsed: 0,
          lastPracticedAt: 4000,
          nextReviewAt: 999_999
        }
      },
      cardRecall: {
        // t1 is overdue (reviewed before); a1 is never reviewed; a2 is in Week 5 (outside week 2)
        t1: {
          streak: 0,
          intervalDays: 1,
          lastReviewedAt: 1000,
          nextReviewAt: 2000,
          lastRating: 'again'
        }
      },
      misconceptionLog: {
        quantifier_order: { count: 2, lastSeenAt: 3000, recentSourceIds: ['ex1'] }
      },
      semesterWeek: 2,
      xp: 0,
      comboStreak: 0,
      bestCombo: 0,
      dailyActivity: {},
      examHistory: []
    };

    const plan = buildTodaySessionQueue({
      course: fixtureCourse,
      progress,
      locale: 'de',
      semesterWeek: 2,
      now: 5000
    });
    const flashcardItems = plan.items.filter((i) => i.kind === 'flashcard');
    expect(flashcardItems[0]?.cardId).toBe('t1'); // Overdue reviewed card comes first
    expect(flashcardItems.some((i) => i.cardId === 'a2')).toBe(false); // Filtered out by Week 2

    // No card appears both as a Step 1 flashcard and a Step 2 prereq_card
    const fcIds = new Set(flashcardItems.map((i) => i.cardId));
    const prereqIds = plan.items
      .filter((i): i is Extract<(typeof plan.items)[number], { kind: 'prereq_card' }> => i.kind === 'prereq_card')
      .map((i) => i.cardId);
    for (const pid of prereqIds) {
      expect(fcIds.has(pid)).toBe(false);
    }

    // Mastered non-due ex1 is NOT recommended for proof practice
    expect(plan.items.some((i) => i.kind === 'exercise' && i.exerciseId === 'ex1')).toBe(false);
  });

  it('persists Today Session completed item IDs per course and resets on calendar day rollover', () => {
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
      const day1 = new Date(2026, 11, 29, 10, 0, 0).getTime();
      const day2 = new Date(2026, 11, 30, 9, 0, 0).getTime();

      expect(loadTodaySessionCompleted('course_a', day1)).toEqual([]);
      saveTodaySessionCompleted('course_a', ['fc:a1'], day1);
      saveTodaySessionCompleted('course_b', ['ex:b1'], day1);

      expect(loadTodaySessionCompleted('course_a', day1)).toEqual(['fc:a1']);
      expect(loadTodaySessionCompleted('course_b', day1)).toEqual(['ex:b1']);

      const updated = markTodaySessionItemDone('course_a', 'ex:ex1', day1);
      expect(updated).toEqual(['fc:a1', 'ex:ex1']);
      // Deduplicates repeated completions
      expect(markTodaySessionItemDone('course_a', 'ex:ex1', day1)).toEqual(['fc:a1', 'ex:ex1']);
      expect(loadTodaySessionCompleted('course_a', day1)).toEqual(['fc:a1', 'ex:ex1']);

      // Calendar day rollover automatically resets completed IDs
      expect(loadTodaySessionCompleted('course_a', day2)).toEqual([]);

      // Snapshot invalidates when unlockedStageKey changes
      const snapItems = [{ id: 'fc:a1', kind: 'flashcard' as const, cardId: 'a1', reason: 'due_srs' as const }];
      saveTodaySessionSnapshot('course_a', snapItems, null, false, 's1', day1);
      expect(loadTodaySessionSnapshot('course_a', null, false, 's1', day1)).toEqual(snapItems);
      expect(loadTodaySessionSnapshot('course_a', null, false, 's1,s2', day1)).toBeNull();

      // clearAllTodaySessionSnapshots wipes every course snapshot
      saveTodaySessionSnapshot('course_b', snapItems, null, false, 's1', day1);
      clearAllTodaySessionSnapshots();
      expect(loadTodaySessionSnapshot('course_a', null, false, 's1', day1)).toBeNull();
      expect(loadTodaySessionSnapshot('course_b', null, false, 's1', day1)).toBeNull();
    } finally {
      if (prevStorage !== undefined) {
        (globalThis as unknown as { localStorage: Storage }).localStorage = prevStorage;
      }
    }
  });
});
