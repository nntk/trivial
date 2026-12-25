import courseOrder from '@content/courses.json';
import type { CourseData, Locale } from '../types';
import {
  assembleCourseFromRaw,
  cloneJson,
  mergeLocaleOverlay,
  TRANSLATION_LOCALES,
  type RawBossesFile,
  type RawCounterexamplesFile,
  type RawCourseMeta,
  type RawExercisesFile,
  type RawStageFile,
  type TranslationLocale
} from './courseAssembly';

const courseMetaModules = import.meta.glob<RawCourseMeta>('../../content/*/course.json', {
  eager: true,
  import: 'default'
});
const stageModules = import.meta.glob<RawStageFile>('../../content/*/stages/*.json', {
  eager: true,
  import: 'default'
});

// Heavy exercises, counterexample drills, and bosses (incl. Lean proof receipts) load lazily
// so initial Atelier paint stays fast and lightweight.
const bossLoaders = import.meta.glob<RawBossesFile>('../../content/*/bosses.json', {
  import: 'default'
});
const exerciseLoaders = import.meta.glob<RawExercisesFile>('../../content/*/exercises/*.json', {
  import: 'default'
});
const counterexampleLoaders = import.meta.glob<RawCounterexamplesFile>(
  '../../content/*/counterexamples.json',
  {
    import: 'default'
  }
);

const localeLoaders: Record<TranslationLocale, Record<string, () => Promise<Record<string, unknown>>>> = {
  en: import.meta.glob<Record<string, unknown>>('../../content/*/locales/en/**/*.json', {
    import: 'default'
  }),
  fr: import.meta.glob<Record<string, unknown>>('../../content/*/locales/fr/**/*.json', {
    import: 'default'
  }),
  it: import.meta.glob<Record<string, unknown>>('../../content/*/locales/it/**/*.json', {
    import: 'default'
  })
};

let detailsLoaded = false;
let inflightDetailsLoad: Promise<CourseData[]> | null = null;
const loadedBossesCache: Record<string, RawBossesFile> = {};
const loadedExercisesCache: Record<string, RawExercisesFile> = {};
const loadedCounterexamplesCache: Record<string, RawCounterexamplesFile> = {};

const loadedOverlayCache: Partial<Record<TranslationLocale, Record<string, Record<string, unknown>>>> = {};
const inflightLocaleLoads: Partial<Record<TranslationLocale, Promise<CourseData[]>>> = {};

function applyLoadedOverlays<T>(slug: string, relPath: string, rawData: T): T {
  let hasOverlay = false;
  for (const loc of TRANSLATION_LOCALES) {
    if (loadedOverlayCache[loc]?.[`../../content/${slug}/locales/${loc}/${relPath}`]) {
      hasOverlay = true;
      break;
    }
  }
  // Avoid expensive JSON deep-clone when no non-DE overlays apply to this file
  if (!hasOverlay) return rawData;

  const cloned = cloneJson(rawData);
  for (const loc of TRANSLATION_LOCALES) {
    const bucket = loadedOverlayCache[loc];
    const overlay = bucket?.[`../../content/${slug}/locales/${loc}/${relPath}`];
    if (overlay) {
      mergeLocaleOverlay(cloned, overlay, loc);
    }
  }
  return cloned;
}

function assembleCourse(slug: string): CourseData {
  const rawMeta = courseMetaModules[`../../content/${slug}/course.json`];
  if (!rawMeta) {
    throw new Error(`Missing content/${slug}/course.json`);
  }
  const meta = applyLoadedOverlays(slug, 'course.json', rawMeta);
  const bosses = detailsLoaded
    ? applyLoadedOverlays(
        slug,
        'bosses.json',
        loadedBossesCache[`../../content/${slug}/bosses.json`] ?? {}
      )
    : {};
  const counterexamples = detailsLoaded
    ? applyLoadedOverlays(
        slug,
        'counterexamples.json',
        loadedCounterexamplesCache[`../../content/${slug}/counterexamples.json`] ?? {}
      )
    : {};

  const stages: RawStageFile[] = [];
  const exercises: RawExercisesFile[] = [];

  for (const fn of meta.stageFiles) {
    const rawStage = stageModules[`../../content/${slug}/stages/${fn}`];
    if (!rawStage) {
      throw new Error(`Missing content/${slug}/stages/${fn}`);
    }
    stages.push(applyLoadedOverlays(slug, `stages/${fn}`, rawStage));

    if (detailsLoaded) {
      const rawEx = loadedExercisesCache[`../../content/${slug}/exercises/${fn}`];
      if (rawEx?.exercises) {
        exercises.push(applyLoadedOverlays(slug, `exercises/${fn}`, rawEx));
      }
    }
  }

  return {
    ...assembleCourseFromRaw({ meta, stages, bosses, exercises, counterexamples }),
    detailsLoaded
  };
}

function buildAllCourses(): CourseData[] {
  return (courseOrder as string[]).map(assembleCourse);
}

/** Eagerly assembled courses containing canonical DE core (stages + bosses); extras load lazily. */
export const COURSES: CourseData[] = buildAllCourses();

let currentCoursesSnapshot: CourseData[] = COURSES;

export function getLoadedCourses(): CourseData[] {
  return currentCoursesSnapshot;
}

export function areCourseDetailsLoaded(): boolean {
  return detailsLoaded;
}

/**
 * Lazily loads canonical DE exercises (incl. Lean sources) and counterexample drills
 * into separate Vite chunks and returns an updated `CourseData[]` snapshot.
 */
export function ensureCourseDetailsLoaded(): Promise<CourseData[]> {
  if (detailsLoaded) {
    return Promise.resolve(currentCoursesSnapshot);
  }
  if (inflightDetailsLoad) return inflightDetailsLoad;

  const bossEntries = Object.entries(bossLoaders);
  const exEntries = Object.entries(exerciseLoaders);
  const ceEntries = Object.entries(counterexampleLoaders);

  inflightDetailsLoad = Promise.all([
    Promise.all(bossEntries.map(async ([key, loadFn]) => [key, await loadFn()] as const)),
    Promise.all(exEntries.map(async ([key, loadFn]) => [key, await loadFn()] as const)),
    Promise.all(ceEntries.map(async ([key, loadFn]) => [key, await loadFn()] as const))
  ])
    .then(([bossLoaded, exLoaded, ceLoaded]) => {
      for (const [key, data] of bossLoaded) {
        loadedBossesCache[key] = data;
      }
      for (const [key, data] of exLoaded) {
        loadedExercisesCache[key] = data;
      }
      for (const [key, data] of ceLoaded) {
        loadedCounterexamplesCache[key] = data;
      }
      detailsLoaded = true;
      currentCoursesSnapshot = buildAllCourses();
      return currentCoursesSnapshot;
    })
    .finally(() => {
      inflightDetailsLoad = null;
    });

  return inflightDetailsLoad;
}

/**
 * Lazily loads the requested curriculum translation overlay chunk (`en`, `fr`, or `it`)
 * and returns a freshly assembled `CourseData[]` array with all loaded overlays merged.
 */
export function ensureCurriculumLocaleLoaded(locale: Locale): Promise<CourseData[]> {
  if (locale === 'de' || loadedOverlayCache[locale]) {
    return Promise.resolve(currentCoursesSnapshot);
  }
  const pending = inflightLocaleLoads[locale];
  if (pending) return pending;

  const loaders = localeLoaders[locale];
  const entries = Object.entries(loaders);

  const loadPromise = Promise.all(
    entries.map(async ([key, loadFn]) => [key, await loadFn()] as const)
  )
    .then((loadedEntries) => {
      const bucket: Record<string, Record<string, unknown>> = {};
      for (const [key, data] of loadedEntries) {
        bucket[key] = data;
      }
      loadedOverlayCache[locale] = bucket;
      currentCoursesSnapshot = buildAllCourses();
      return currentCoursesSnapshot;
    })
    .finally(() => {
      delete inflightLocaleLoads[locale];
    });

  inflightLocaleLoads[locale] = loadPromise;
  return loadPromise;
}

/** Loads lazy course details and all non-DE curriculum overlays (primarily for unit tests). */
export async function loadAllCurriculumLocales(): Promise<CourseData[]> {
  await ensureCourseDetailsLoaded();
  for (const loc of TRANSLATION_LOCALES) {
    await ensureCurriculumLocaleLoaded(loc);
  }
  return currentCoursesSnapshot;
}
