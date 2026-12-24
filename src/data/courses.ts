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
const bossesModules = import.meta.glob<RawBossesFile>('../../content/*/bosses.json', {
  eager: true,
  import: 'default'
});
const exerciseModules = import.meta.glob<RawExercisesFile>('../../content/*/exercises/*.json', {
  eager: true,
  import: 'default'
});
const counterexampleModules = import.meta.glob<RawCounterexamplesFile>(
  '../../content/*/counterexamples.json',
  {
    eager: true,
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

const loadedOverlayCache: Partial<Record<TranslationLocale, Record<string, Record<string, unknown>>>> = {};
const inflightLocaleLoads: Partial<Record<TranslationLocale, Promise<CourseData[]>>> = {};

function applyLoadedOverlays<T>(slug: string, relPath: string, rawData: T): T {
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
  const bosses = applyLoadedOverlays(
    slug,
    'bosses.json',
    bossesModules[`../../content/${slug}/bosses.json`] ?? {}
  );
  const counterexamples = applyLoadedOverlays(
    slug,
    'counterexamples.json',
    counterexampleModules[`../../content/${slug}/counterexamples.json`] ?? {}
  );

  const stages: RawStageFile[] = [];
  const exercises: RawExercisesFile[] = [];

  for (const fn of meta.stageFiles) {
    const rawStage = stageModules[`../../content/${slug}/stages/${fn}`];
    if (!rawStage) {
      throw new Error(`Missing content/${slug}/stages/${fn}`);
    }
    stages.push(applyLoadedOverlays(slug, `stages/${fn}`, rawStage));

    const rawEx = exerciseModules[`../../content/${slug}/exercises/${fn}`];
    if (rawEx?.exercises) {
      exercises.push(applyLoadedOverlays(slug, `exercises/${fn}`, rawEx));
    }
  }

  return assembleCourseFromRaw({ meta, stages, bosses, exercises, counterexamples });
}

function buildAllCourses(): CourseData[] {
  return (courseOrder as string[]).map(assembleCourse);
}

/** Eagerly assembled courses containing canonical DE text (plus any already-loaded locale overlays). */
export const COURSES: CourseData[] = buildAllCourses();

let currentCoursesSnapshot: CourseData[] = COURSES;

export function getLoadedCourses(): CourseData[] {
  return currentCoursesSnapshot;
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

/** Loads all non-DE curriculum overlays (primarily for unit tests). */
export async function loadAllCurriculumLocales(): Promise<CourseData[]> {
  for (const loc of TRANSLATION_LOCALES) {
    await ensureCurriculumLocaleLoaded(loc);
  }
  return currentCoursesSnapshot;
}
