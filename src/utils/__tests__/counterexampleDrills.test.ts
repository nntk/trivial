import { beforeAll, describe, expect, it } from 'vitest';
import { loadAllCurriculumLocales } from '../../data/courses';
import type { CourseData, CounterexampleDrill, LocalizedTextMap } from '../../types';

const LOCALES = ['de', 'en', 'fr', 'it'] as const;

function assertLocalizedText(map: LocalizedTextMap, context: string) {
  expect(typeof map.de, `${context}.de must be a string`).toBe('string');
  expect((map.de || '').trim().length, `${context}.de must be non-empty`).toBeGreaterThan(0);

  for (const loc of LOCALES) {
    const val = map[loc];
    if (val === undefined) continue;
    expect(typeof val, `${context}.${loc} must be a string`).toBe('string');
    expect(val.trim().length, `${context}.${loc} must be non-empty`).toBeGreaterThan(0);
    expect(val, `${context}.${loc} must use Swiss German 'ss' (no 'ß')`).not.toContain('ß');
    // Check balanced single '$' delimiters
    const cleaned = val.replace(/\\\$/g, '').replace(/\$\$[\s\S]+?\$\$/g, '');
    const dollarCount = (cleaned.match(/\$/g) || []).length;
    expect(dollarCount % 2, `${context}.${loc} has unbalanced '$' delimiters`).toBe(0);
  }
}

describe('COUNTEREXAMPLE_DRILLS integrity & localization', () => {
  let courses: CourseData[] = [];
  let drills: CounterexampleDrill[] = [];

  beforeAll(async () => {
    courses = await loadAllCurriculumLocales();
    drills = courses.flatMap((c) => c.counterexampleDrills ?? []);
  });

  it('provides 20 drills for Analysis 1 and 20 drills for Linear Algebra I', () => {
    const anaDrills = drills.filter((d) => d.courseId === 'trivial_analysis1_v1');
    const laDrills = drills.filter((d) => d.courseId === 'trivial_linalg1_v1');
    expect(anaDrills.length).toBe(20);
    expect(laDrills.length).toBe(20);
  });

  it('has unique IDs, valid cardIds, 4-language parity, balanced LaTeX, and valid answers', () => {
    const courseById = new Map(courses.map((c) => [c.courseId, c]));
    const seenDrillIds = new Set<string>();

    for (const drill of drills) {
      expect(seenDrillIds.has(drill.id), `duplicate drill id ${drill.id}`).toBe(false);
      seenDrillIds.add(drill.id);

      const course = courseById.get(drill.courseId);
      expect(course, `unknown courseId ${drill.courseId} on ${drill.id}`).toBeDefined();
      const cardExists = course!.cards.some((c) => c.id === drill.cardId);
      expect(cardExists, `unknown cardId ${drill.cardId} on ${drill.id}`).toBe(true);

      assertLocalizedText(drill.theoremTitle, `${drill.id}.theoremTitle`);
      assertLocalizedText(drill.theoremStatement, `${drill.id}.theoremStatement`);
      expect(drill.hypotheses.length, `${drill.id} must have >=1 hypothesis`).toBeGreaterThan(0);

      const seenHypIds = new Set<string>();
      for (const hyp of drill.hypotheses) {
        expect(seenHypIds.has(hyp.id), `duplicate hyp id ${drill.id}:${hyp.id}`).toBe(false);
        seenHypIds.add(hyp.id);

        assertLocalizedText(hyp.hypothesisLabel, `${drill.id}.${hyp.id}.hypothesisLabel`);
        assertLocalizedText(hyp.prompt, `${drill.id}.${hyp.id}.prompt`);
        expect(hyp.options.length, `${drill.id}.${hyp.id} must have >=2 options`).toBeGreaterThanOrEqual(2);
        expect(
          hyp.options.some((o) => o.isCorrect),
          `${drill.id}.${hyp.id} must have at least one correct option`
        ).toBe(true);

        for (const opt of hyp.options) {
          assertLocalizedText(opt.text, `${drill.id}.${hyp.id}.${opt.id}.text`);
          assertLocalizedText(opt.explanation, `${drill.id}.${hyp.id}.${opt.id}.explanation`);
        }
      }
    }
  });
});
