import { beforeAll, describe, expect, it, vi } from 'vitest';
import { COURSES, loadAllCurriculumLocales } from '../../data/courses';
import type { CourseData } from '../../types';

describe('COURSES canonical DE + lazy locale overlay assembly', () => {
  let mergedCourses: CourseData[] = [];

  beforeAll(async () => {
    mergedCourses = await loadAllCurriculumLocales();
  });

  it('keeps canonical DE loaded eagerly before async overlays', () => {
    expect(COURSES.length).toBe(2);
    expect(COURSES[0].cards[0].text.de.title.trim().length).toBeGreaterThan(0);
    expect(COURSES[1].cards[0].text.de.title.trim().length).toBeGreaterThan(0);
  });

  it('merges EN/FR/IT overlays lazily across both courses', () => {
    expect(mergedCourses.length).toBe(2);
    const [ana, la] = mergedCourses;

    expect(ana.courseId).toBe('trivial_analysis1_v1');
    expect(ana.cards.length).toBe(180);
    expect(ana.recipes.length).toBe(126);
    expect(ana.nearMisses.length).toBe(19);
    expect(ana.bosses.length).toBe(4);
    expect(ana.exercises.length).toBe(100);
    expect(ana.counterexampleDrills?.length).toBe(20);

    expect(la.courseId).toBe('trivial_linalg1_v1');
    expect(la.cards.length).toBe(121);
    expect(la.recipes.length).toBe(60);
    expect(la.nearMisses.length).toBe(12);
    expect(la.bosses.length).toBe(4);
    expect(la.exercises.length).toBe(75);
    expect(la.counterexampleDrills?.length).toBe(20);

    for (const course of mergedCourses) {
      for (const loc of ['de', 'en', 'fr', 'it'] as const) {
        expect(course.title[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.chapterStages[0].label[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.cards[0].text[loc]?.title.trim().length).toBeGreaterThan(0);
        expect(course.recipes[0].reactionExplanation[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.nearMisses[0].explanation[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.bosses[0].title[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.bosses[0].phase1Hypotheses[0].text[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.exercises[0].title[loc]?.trim().length).toBeGreaterThan(0);
        expect(course.exercises[0].hints[0][loc]?.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('loads split core and detail locale overlays cleanly regardless of load order', async () => {
    // Order A: locale core loaded BEFORE course details
    vi.resetModules();
    const modA = await import('../../data/courses');
    expect(modA.areCourseDetailsLoaded()).toBe(false);
    const coreOnlyEn = await modA.ensureCurriculumLocaleLoaded('en');
    expect(modA.areCourseDetailsLoaded()).toBe(false);
    expect(coreOnlyEn[0].title.en?.trim().length).toBeGreaterThan(0);
    expect(coreOnlyEn[0].cards[0].text.en?.title.trim().length).toBeGreaterThan(0);
    expect(coreOnlyEn[0].exercises.length).toBe(0);

    // Once course details load, EN detail overlays (exercises, bosses, counterexamples) merge automatically
    const afterDetailsEn = await modA.ensureCourseDetailsLoaded();
    expect(modA.areCourseDetailsLoaded()).toBe(true);
    expect(afterDetailsEn[0].exercises[0].title.en?.trim().length).toBeGreaterThan(0);
    expect(afterDetailsEn[0].bosses[0].title.en?.trim().length).toBeGreaterThan(0);
    expect(afterDetailsEn[0].counterexampleDrills?.[0].theoremTitle.en?.trim().length).toBeGreaterThan(0);

    // Order B: course details loaded BEFORE locale
    vi.resetModules();
    const modB = await import('../../data/courses');
    await modB.ensureCourseDetailsLoaded();
    const fullFr = await modB.ensureCurriculumLocaleLoaded('fr');
    expect(fullFr[0].cards[0].text.fr?.title.trim().length).toBeGreaterThan(0);
    expect(fullFr[0].exercises[0].title.fr?.trim().length).toBeGreaterThan(0);
    expect(fullFr[0].bosses[0].title.fr?.trim().length).toBeGreaterThan(0);
  });
});
