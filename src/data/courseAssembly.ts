import type {
  ChapterStage,
  CounterexampleDrill,
  CourseData,
  Locale,
  LocalizedTextMap,
  MathCard,
  NearMissCounterexample,
  PracticeExercise,
  ProofBoss,
  SynthesisRecipe
} from '../types.ts';

export type TranslationLocale = Exclude<Locale, 'de'>;

export const ALL_LOCALES: ReadonlyArray<Locale> = ['de', 'en', 'fr', 'it'];
export const TRANSLATION_LOCALES: ReadonlyArray<TranslationLocale> = ['en', 'fr', 'it'];
export const LOCALE_KEY_SET: ReadonlySet<string> = new Set<string>(ALL_LOCALES);
export const CARD_TEXT_KEYS: ReadonlyArray<'title' | 'shortDesc' | 'intuition'> = [
  'title',
  'shortDesc',
  'intuition'
];

export interface RawCourseMeta {
  courseId: string;
  defaultLocale: Locale;
  notationHint?: string;
  compactLabel?: string;
  shortLabel: LocalizedTextMap;
  title: LocalizedTextMap;
  subtitle: LocalizedTextMap;
  chapters: Array<{ key: string; label: LocalizedTextMap }>;
  stageFiles: string[];
}

export interface RawStageFile {
  id: string;
  key: string;
  chapterPrefixes: string[];
  shortTitle: LocalizedTextMap;
  label: LocalizedTextMap;
  semesterWeeks?: number[];
  cards: MathCard[];
  recipes?: SynthesisRecipe[];
  nearMisses?: NearMissCounterexample[];
}

export interface RawBossesFile {
  auxiliaryCards?: MathCard[];
  bosses?: ProofBoss[];
}

export interface RawExercisesFile {
  exercises?: PracticeExercise[];
}

export interface RawCounterexamplesFile {
  counterexamples?: CounterexampleDrill[];
}

export interface RawCourseBundle {
  meta: RawCourseMeta;
  stages: RawStageFile[];
  bosses: RawBossesFile;
  exercises: RawExercisesFile[];
  counterexamples: RawCounterexamplesFile;
}

export function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function pairKey(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

export function isLocaleMap(obj: unknown): obj is Record<string, unknown> {
  if (!isPlainObject(obj) || !('de' in obj)) return false;
  const keys = Object.keys(obj);
  if (keys.length === 0 || !keys.every((k) => LOCALE_KEY_SET.has(k))) return false;
  const deVal = obj.de;
  if (typeof deVal === 'string') {
    return keys.every((k) => typeof obj[k] === 'string');
  }
  if (isPlainObject(deVal) && CARD_TEXT_KEYS.every((k) => k in deVal)) {
    return keys.every((k) => {
      const v = obj[k];
      return (
        isPlainObject(v) &&
        typeof v.title === 'string' &&
        typeof v.shortDesc === 'string' &&
        typeof v.intuition === 'string'
      );
    });
  }
  return false;
}

export function getItemOverlayKey(item: unknown): string | null {
  if (!isPlainObject(item)) return null;
  if (typeof item.id === 'string' && item.id.length > 0) return item.id;
  if (typeof item.key === 'string' && item.key.length > 0) return item.key;
  if (
    Array.isArray(item.inputs) &&
    item.inputs.length === 2 &&
    typeof item.inputs[0] === 'string' &&
    typeof item.inputs[1] === 'string'
  ) {
    const [a, b] = pairKey(item.inputs[0], item.inputs[1]);
    return `${a}+${b}`;
  }
  return null;
}

/**
 * Merges a locale overlay tree into `base` in place.
 * When `errors` is provided, stale/unknown keys, length mismatches, and shape errors are recorded.
 */
export function mergeLocaleOverlay(
  base: unknown,
  overlay: unknown,
  loc: TranslationLocale,
  path = '',
  errors?: string[]
): void {
  if (overlay === undefined || overlay === null) return;

  if (isLocaleMap(base)) {
    const deVal = base.de;
    if (typeof deVal === 'string') {
      if (typeof overlay !== 'string') {
        errors?.push(`${path}: expected string translation for '${loc}', got ${typeof overlay}`);
      } else {
        base[loc] = overlay;
      }
      return;
    }
    if (isPlainObject(deVal)) {
      if (!isPlainObject(overlay)) {
        errors?.push(`${path}: expected card text object for '${loc}', got ${typeof overlay}`);
      } else {
        if (errors) {
          const extra = Object.keys(overlay)
            .filter((k) => !(k in deVal))
            .sort();
          const missing = CARD_TEXT_KEYS.filter((k) => !(k in overlay)).sort();
          if (extra.length > 0) {
            errors.push(`${path}: unexpected card text field(s) ${JSON.stringify(extra)}`);
          }
          if (missing.length > 0) {
            errors.push(`${path}: card text object missing field(s) ${JSON.stringify(missing)}`);
          }
        }
        base[loc] = overlay;
      }
    }
    return;
  }

  if (isPlainObject(base)) {
    if (!isPlainObject(overlay)) {
      errors?.push(`${path}: expected object overlay, got ${typeof overlay}`);
      return;
    }
    for (const [k, v] of Object.entries(overlay)) {
      const subPath = path ? `${path}.${k}` : k;
      if (!Object.prototype.hasOwnProperty.call(base, k)) {
        errors?.push(`${subPath}: stale or unknown field key not in canonical DE`);
        continue;
      }
      mergeLocaleOverlay(base[k], v, loc, subPath, errors);
    }
    return;
  }

  if (Array.isArray(base)) {
    if (base.length === 0) {
      if (
        errors &&
        !(
          (Array.isArray(overlay) && overlay.length === 0) ||
          (isPlainObject(overlay) && Object.keys(overlay).length === 0)
        )
      ) {
        errors.push(`${path}: non-empty overlay for empty canonical list`);
      }
      return;
    }

    if (base.every(isLocaleMap)) {
      if (!Array.isArray(overlay)) {
        errors?.push(
          `${path}: expected list overlay of length ${base.length}, got ${typeof overlay}`
        );
        return;
      }
      if (errors && overlay.length !== base.length) {
        errors.push(`${path}: overlay list length ${overlay.length} != canonical length ${base.length}`);
      }
      const len = Math.min(base.length, overlay.length);
      for (let i = 0; i < len; i++) {
        if (overlay[i] !== undefined && overlay[i] !== null) {
          mergeLocaleOverlay(base[i], overlay[i], loc, `${path}[${i}]`, errors);
        }
      }
      return;
    }

    if (base.every((el) => getItemOverlayKey(el) !== null)) {
      if (!isPlainObject(overlay)) {
        errors?.push(`${path}: expected ID-keyed object overlay, got ${typeof overlay}`);
        return;
      }
      const byKey = new Map<string, unknown>();
      for (const el of base) {
        const key = getItemOverlayKey(el);
        if (key) byKey.set(key, el);
      }
      for (const [k, v] of Object.entries(overlay)) {
        const subPath = `${path}[${k}]`;
        if (!byKey.has(k)) {
          errors?.push(`${subPath}: stale or unknown item key '${k}' not in canonical DE`);
          continue;
        }
        mergeLocaleOverlay(byKey.get(k), v, loc, subPath, errors);
      }
      return;
    }

    errors?.push(`${path}: overlay targets unkeyed non-localized array`);
    return;
  }

  errors?.push(`${path}: overlay targets non-localized scalar field`);
}

export function assembleCourseFromRaw(raw: RawCourseBundle): CourseData {
  const { meta, stages, bosses, exercises: exerciseFiles, counterexamples } = raw;

  const chapterStages: ChapterStage[] = [];
  const cards: MathCard[] = [];
  const recipes: SynthesisRecipe[] = [];
  const nearMisses: NearMissCounterexample[] = [];

  for (const st of stages) {
    chapterStages.push({
      id: st.id,
      key: st.key,
      chapterPrefixes: st.chapterPrefixes,
      shortTitle: st.shortTitle,
      label: st.label,
      starterCardIds: st.cards.filter((c) => c.isStarter).map((c) => c.id),
      theoremIds: st.cards.filter((c) => !c.isStarter && c.category === 'theorem').map((c) => c.id),
      ...(Array.isArray(st.semesterWeeks) && st.semesterWeeks.length > 0
        ? { semesterWeeks: st.semesterWeeks }
        : {})
    });
    cards.push(...st.cards);
    if (st.recipes) recipes.push(...st.recipes);
    if (st.nearMisses) nearMisses.push(...st.nearMisses);
  }

  if (bosses.auxiliaryCards) {
    cards.push(...bosses.auxiliaryCards);
  }

  const exercises: PracticeExercise[] = [];
  for (const exFile of exerciseFiles) {
    if (exFile.exercises) {
      exercises.push(...exFile.exercises);
    }
  }

  return {
    courseId: meta.courseId,
    defaultLocale: meta.defaultLocale,
    notationHint: meta.notationHint,
    compactLabel: meta.compactLabel,
    shortLabel: meta.shortLabel,
    title: meta.title,
    subtitle: meta.subtitle,
    chapters: meta.chapters,
    chapterStages,
    cards,
    recipes,
    nearMisses,
    bosses: bosses.bosses ?? [],
    exercises,
    counterexampleDrills: counterexamples.counterexamples ?? []
  };
}
