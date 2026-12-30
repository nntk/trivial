import { beforeAll, describe, expect, it } from 'vitest';
import { loadAllCurriculumLocales } from '../../data/courses';
import type { CourseData } from '../../types';
import { deterministicShuffle } from '../shuffle';

describe('deterministicShuffle & answer-position fairness', () => {
  let loadedCourses: CourseData[] = [];
  beforeAll(async () => {
    loadedCourses = await loadAllCurriculumLocales();
  });

  it('is deterministic for the same seed and does not mutate input', () => {
    const original = ['a', 'b', 'c', 'd'];
    const first = deterministicShuffle(original, 'seed-1');
    const second = deterministicShuffle(original, 'seed-1');
    expect(first).toEqual(second);
    expect(original).toEqual(['a', 'b', 'c', 'd']);
    expect([...first].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('eliminates index-0 position bias across live MC, Guided Proof choice, and Counterexample drills', () => {
    let mcTotal = 0;
    let mcFirst = 0;
    let gpChoiceTotal = 0;
    let gpChoiceFirst = 0;
    let ceTotal = 0;
    let ceFirst = 0;

    for (const course of loadedCourses) {
      for (const ex of course.exercises) {
        if (ex.kind === 'multiple_choice' && ex.options && ex.correctOptionId) {
          mcTotal += 1;
          const sh = deterministicShuffle(ex.options, `mc:${ex.id}`);
          if (sh[0]?.id === ex.correctOptionId) mcFirst += 1;
        }
        for (const st of ex.guidedSteps || []) {
          if (st.mechanic === 'choice') {
            gpChoiceTotal += 1;
            const sh = deterministicShuffle(st.options, `gp_choice:${ex.id}:${st.id}`);
            if (sh[0]?.id === st.correctOptionId) gpChoiceFirst += 1;
          }
        }
      }
      for (const drill of course.counterexampleDrills || []) {
        for (const hyp of drill.hypotheses) {
          ceTotal += 1;
          const sh = deterministicShuffle(hyp.options, `ce:${drill.id}:${hyp.id}`);
          if (sh[0]?.isCorrect) ceFirst += 1;
        }
      }
    }

    expect(mcTotal).toBeGreaterThan(20);
    expect(mcFirst / mcTotal).toBeLessThan(0.5);

    expect(gpChoiceTotal).toBeGreaterThan(20);
    expect(gpChoiceFirst / gpChoiceTotal).toBeLessThan(0.55);

    expect(ceTotal).toBeGreaterThan(50);
    expect(ceFirst / ceTotal).toBeLessThan(0.5);
  });

  it('produces all 24 permutations for 4-item lists without LCG low-bit degeneracy', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      seen.add(deterministicShuffle([0, 1, 2, 3], `perm-${i}`).join(','));
    }
    expect(seen.size).toBe(24);
  });
});
