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

const coreLocaleLoaders: Record<
  TranslationLocale,
  Record<string, () => Promise<Record<string, unknown>>>
> = {
  en: import.meta.glob<Record<string, unknown>>(
    ['../../content/*/locales/en/course.json', '../../content/*/locales/en/stages/*.json'],
    { import: 'default' }
  ),
  fr: import.meta.glob<Record<string, unknown>>(
    ['../../content/*/locales/fr/course.json', '../../content/*/locales/fr/stages/*.json'],
    { import: 'default' }
  ),
  it: import.meta.glob<Record<string, unknown>>(
    ['../../content/*/locales/it/course.json', '../../content/*/locales/it/stages/*.json'],
    { import: 'default' }
  )
};

const detailLocaleLoaders: Record<
  TranslationLocale,
  Record<string, () => Promise<Record<string, unknown>>>
> = {
  en: import.meta.glob<Record<string, unknown>>(
    [
      '../../content/*/locales/en/bosses.json',
      '../../content/*/locales/en/counterexamples.json',
      '../../content/*/locales/en/exercises/*.json'
    ],
    { import: 'default' }
  ),
  fr: import.meta.glob<Record<string, unknown>>(
    [
      '../../content/*/locales/fr/bosses.json',
      '../../content/*/locales/fr/counterexamples.json',
      '../../content/*/locales/fr/exercises/*.json'
    ],
    { import: 'default' }
  ),
  it: import.meta.glob<Record<string, unknown>>(
    [
      '../../content/*/locales/it/bosses.json',
      '../../content/*/locales/it/counterexamples.json',
      '../../content/*/locales/it/exercises/*.json'
    ],
    { import: 'default' }
  )
};

let detailsLoaded = false;
let inflightDetailsLoad: Promise<CourseData[]> | null = null;
const loadedBossesCache: Record<string, RawBossesFile> = {};
const loadedExercisesCache: Record<string, RawExercisesFile> = {};
const loadedCounterexamplesCache: Record<string, RawCounterexamplesFile> = {};

const loadedOverlayCache: Partial<Record<TranslationLocale, Record<string, Record<string, unknown>>>> = {};
const loadedCoreLocales = new Set<TranslationLocale>();
const loadedDetailLocales = new Set<TranslationLocale>();
const inflightCoreLocaleLoads: Partial<Record<TranslationLocale, Promise<CourseData[]>>> = {};
const inflightDetailLocaleLoads: Partial<Record<TranslationLocale, Promise<CourseData[]>>> = {};

function mergeIntoLocaleBucket(
  locale: TranslationLocale,
  loadedEntries: ReadonlyArray<readonly [string, Record<string, unknown>]>
): void {
  const bucket = loadedOverlayCache[locale] ?? (loadedOverlayCache[locale] = {});
  for (const [key, data] of loadedEntries) {
    bucket[key] = data;
  }
}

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

/** Eagerly assembled courses containing canonical DE core (course metadata + stages); bosses, exercises & counterexamples load lazily. */
export const COURSES: CourseData[] = buildAllCourses();

let currentCoursesSnapshot: CourseData[] = COURSES;

export function getLoadedCourses(): CourseData[] {
  return currentCoursesSnapshot;
}

export function areCourseDetailsLoaded(): boolean {
  return detailsLoaded;
}

/**
 * Lazily loads canonical DE exercises (incl. Lean receipt metadata) and counterexample drills
 * into separate Vite chunks and returns an updated `CourseData[]` snapshot.
 * Prioritizes `priorityCourseId` entries first when scheduling module requests.
 */
export function ensureCourseDetailsLoaded(priorityCourseId?: string): Promise<CourseData[]> {
  if (detailsLoaded) {
    return Promise.resolve(currentCoursesSnapshot);
  }
  if (inflightDetailsLoad) return inflightDetailsLoad;

  const prioritySlug = priorityCourseId
    ? (courseOrder as string[]).find((slug) => {
        const meta = courseMetaModules[`../../content/${slug}/course.json`];
        return meta?.courseId === priorityCourseId;
      })
    : undefined;
  const sortPriority = <T,>(entries: Array<[string, T]>) => {
    if (!prioritySlug) return entries;
    const prefix = `../../content/${prioritySlug}/`;
    return [...entries].sort(([a], [b]) => {
      const pa = a.startsWith(prefix) ? 0 : 1;
      const pb = b.startsWith(prefix) ? 0 : 1;
      return pa - pb;
    });
  };

  const bossEntries = sortPriority(Object.entries(bossLoaders));
  const exEntries = sortPriority(Object.entries(exerciseLoaders));
  const ceEntries = sortPriority(Object.entries(counterexampleLoaders));
  const preActiveLocales = TRANSLATION_LOCALES.filter(
    (loc) => loadedCoreLocales.has(loc) || Boolean(inflightCoreLocaleLoads[loc])
  );

  inflightDetailsLoad = Promise.all([
    Promise.all(bossEntries.map(async ([key, loadFn]) => [key, await loadFn()] as const)),
    Promise.all(exEntries.map(async ([key, loadFn]) => [key, await loadFn()] as const)),
    Promise.all(ceEntries.map(async ([key, loadFn]) => [key, await loadFn()] as const)),
    Promise.allSettled(preActiveLocales.map((loc) => ensureCurriculumLocaleDetailsLoaded(loc)))
  ])
    .then(async ([bossLoaded, exLoaded, ceLoaded]) => {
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
      const newlyActiveLocales = TRANSLATION_LOCALES.filter(
        (loc) =>
          !loadedDetailLocales.has(loc) &&
          (loadedCoreLocales.has(loc) || Boolean(inflightCoreLocaleLoads[loc]))
      );
      if (newlyActiveLocales.length > 0) {
        await Promise.allSettled(
          newlyActiveLocales.map((loc) => ensureCurriculumLocaleDetailsLoaded(loc))
        );
      }
      currentCoursesSnapshot = buildAllCourses();
      return currentCoursesSnapshot;
    })
    .finally(() => {
      inflightDetailsLoad = null;
    });

  return inflightDetailsLoad;
}

function ensureCurriculumLocaleCoreLoaded(locale: TranslationLocale): Promise<CourseData[]> {
  if (loadedCoreLocales.has(locale)) {
    return Promise.resolve(currentCoursesSnapshot);
  }
  const pending = inflightCoreLocaleLoads[locale];
  if (pending) return pending;

  const entries = Object.entries(coreLocaleLoaders[locale]);
  const loadPromise = Promise.all(
    entries.map(async ([key, loadFn]) => [key, await loadFn()] as const)
  )
    .then((loadedEntries) => {
      mergeIntoLocaleBucket(locale, loadedEntries);
      loadedCoreLocales.add(locale);
      currentCoursesSnapshot = buildAllCourses();
      return currentCoursesSnapshot;
    })
    .finally(() => {
      delete inflightCoreLocaleLoads[locale];
    });

  inflightCoreLocaleLoads[locale] = loadPromise;
  return loadPromise;
}

/**
 * Lazily loads the exercises, bosses, and counterexample translation overlays
 * (`content-locale-details-{en,fr,it}`) for a non-DE locale.
 */
export function ensureCurriculumLocaleDetailsLoaded(locale: Locale): Promise<CourseData[]> {
  if (locale === 'de' || loadedDetailLocales.has(locale)) {
    return Promise.resolve(currentCoursesSnapshot);
  }
  const pending = inflightDetailLocaleLoads[locale];
  if (pending) return pending;

  const entries = Object.entries(detailLocaleLoaders[locale]);
  const loadPromise = Promise.all(
    entries.map(async ([key, loadFn]) => [key, await loadFn()] as const)
  )
    .then((loadedEntries) => {
      mergeIntoLocaleBucket(locale, loadedEntries);
      loadedDetailLocales.add(locale);
      if (detailsLoaded) {
        currentCoursesSnapshot = buildAllCourses();
      }
      return currentCoursesSnapshot;
    })
    .finally(() => {
      delete inflightDetailLocaleLoads[locale];
    });

  inflightDetailLocaleLoads[locale] = loadPromise;
  return loadPromise;
}

/**
 * Lazily loads the requested curriculum translation overlay (`en`, `fr`, or `it`).
 * Loads core overlays (`course.json` + `stages/*.json`) immediately so Atelier paints quickly,
 * and loads detail overlays (`bosses.json`, `counterexamples.json`, `exercises/*.json`)
 * once course details are loaded.
 */
export async function ensureCurriculumLocaleLoaded(locale: Locale): Promise<CourseData[]> {
  if (locale === 'de') {
    return currentCoursesSnapshot;
  }
  if (detailsLoaded) {
    const [coreRes, detailsRes] = await Promise.allSettled([
      ensureCurriculumLocaleCoreLoaded(locale),
      ensureCurriculumLocaleDetailsLoaded(locale)
    ]);
    if (coreRes.status === 'rejected') {
      throw coreRes.reason;
    }
    if (detailsRes.status === 'rejected') {
      throw detailsRes.reason;
    }
    return currentCoursesSnapshot;
  }
  await ensureCurriculumLocaleCoreLoaded(locale);
  if (detailsLoaded && !loadedDetailLocales.has(locale)) {
    await ensureCurriculumLocaleDetailsLoaded(locale).catch(() => currentCoursesSnapshot);
  }
  return currentCoursesSnapshot;
}

/** Loads lazy course details and all non-DE curriculum overlays (primarily for unit tests). */
export async function loadAllCurriculumLocales(): Promise<CourseData[]> {
  await ensureCourseDetailsLoaded();
  for (const loc of TRANSLATION_LOCALES) {
    await ensureCurriculumLocaleLoaded(loc);
  }
  return currentCoursesSnapshot;
}
