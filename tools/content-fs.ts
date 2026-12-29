/**
 * Node 22 filesystem loader for Trivial's canonical DE + locales/{en,fr,it}/ curriculum.
 * Shares pure overlay-merging and assembly logic with Vite via `src/data/courseAssembly.ts`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_LOCALES,
  CARD_TEXT_KEYS,
  TRANSLATION_LOCALES,
  assembleCourseFromRaw,
  cloneJson,
  getItemOverlayKey,
  isLocaleMap,
  isPlainObject,
  mergeLocaleOverlay,
  type RawBossesFile,
  type RawCounterexamplesFile,
  type RawCourseMeta,
  type RawExercisesFile,
  type RawStageFile,
  type TranslationLocale
} from '../src/data/courseAssembly.ts';
import type { CourseData } from '../src/types.ts';

export { ALL_LOCALES, CARD_TEXT_KEYS, TRANSLATION_LOCALES };

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONTENT_DIR = path.join(ROOT, 'content');

export interface LoadedCourseFiles {
  name: string;
  meta: RawCourseMeta;
  stages: Array<[string, RawStageFile]>;
  bosses: RawBossesFile;
  exercises: Array<[string, RawExercisesFile]>;
  counterexamples: RawCounterexamplesFile;
  canonical: {
    meta: RawCourseMeta;
    stages: Array<[string, RawStageFile]>;
    bosses: RawBossesFile;
    exercises: Array<[string, RawExercisesFile]>;
    counterexamples: RawCounterexamplesFile;
  };
  hasLocalesDir: boolean;
  overlayErrors: string[];
}

export function readJson<T = unknown>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

export function courseNames(): string[] {
  return readJson<string[]>(path.join(CONTENT_DIR, 'courses.json'));
}

function confinePath(base: string, target: string): string {
  const resolvedBase = path.resolve(base);
  const resolvedTarget = path.resolve(target);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error(`Path ${target} escapes base directory ${base}`);
  }
  return resolvedTarget;
}

export function courseDir(name: string): string {
  if (!name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
    throw new Error(`Invalid course folder name: ${JSON.stringify(name)}`);
  }
  return confinePath(CONTENT_DIR, path.join(CONTENT_DIR, name));
}

function listJsonRelative(dir: string, rootDir = dir, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listJsonRelative(full, rootDir, out);
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      out.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

export function findInlineNonDeLocales(obj: unknown, currentPath = ''): string[] {
  const issues: string[] = [];
  if (isLocaleMap(obj)) {
    const extra = Object.keys(obj)
      .filter((k) => k !== 'de')
      .sort();
    if (extra.length > 0) {
      issues.push(
        `${currentPath}: contains inline non-DE locale(s) ${JSON.stringify(extra)} (move to locales/<loc>/)`
      );
    }
    return issues;
  }
  if (isPlainObject(obj)) {
    // Catch objects that look like locale maps (`de` is string or card text) with unexpected keys (e.g. `es`)
    if (
      'de' in obj &&
      (typeof obj.de === 'string' ||
        (isPlainObject(obj.de) && CARD_TEXT_KEYS.every((k) => k in (obj.de as Record<string, unknown>))))
    ) {
      const extra = Object.keys(obj)
        .filter((k) => k !== 'de')
        .sort();
      if (extra.length > 0) {
        issues.push(
          `${currentPath}: contains unexpected inline locale key(s) ${JSON.stringify(extra)} alongside 'de'`
        );
        return issues;
      }
    }
    for (const [k, v] of Object.entries(obj)) {
      issues.push(...findInlineNonDeLocales(v, currentPath ? `${currentPath}.${k}` : k));
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      const tag = getItemOverlayKey(item) ?? String(idx);
      issues.push(...findInlineNonDeLocales(item, `${currentPath}[${tag}]`));
    });
  }
  return issues;
}

export function collectMissingLocales(
  obj: unknown,
  targetLocales: ReadonlyArray<TranslationLocale> = TRANSLATION_LOCALES,
  rootPath = ''
): Record<TranslationLocale, string[]> {
  const missing: Record<TranslationLocale, string[]> = { en: [], fr: [], it: [] };

  const walk = (cur: unknown, curPath: string): void => {
    if (isLocaleMap(cur)) {
      for (const loc of targetLocales) {
        const val = cur[loc];
        if (val === undefined || val === null) {
          missing[loc].push(curPath);
        } else if (typeof val === 'string' && !val.trim()) {
          missing[loc].push(curPath);
        } else if (
          isPlainObject(val) &&
          CARD_TEXT_KEYS.some((k) => !String(val[k] ?? '').trim())
        ) {
          missing[loc].push(curPath);
        }
      }
      return;
    }
    if (isPlainObject(cur)) {
      for (const [k, v] of Object.entries(cur)) {
        walk(v, curPath ? `${curPath}.${k}` : k);
      }
    } else if (Array.isArray(cur)) {
      cur.forEach((item, idx) => {
        const tag = getItemOverlayKey(item) ?? String(idx);
        walk(item, `${curPath}[${tag}]`);
      });
    }
  };

  walk(obj, rootPath);
  return missing;
}

export function loadCourseFiles(name: string): LoadedCourseFiles {
  const cdir = courseDir(name);
  const rawMeta = readJson<RawCourseMeta>(path.join(cdir, 'course.json'));
  const stageFiles = [...rawMeta.stageFiles];
  const rawStages: Array<[string, RawStageFile]> = stageFiles.map((fn) => [
    fn,
    readJson<RawStageFile>(path.join(cdir, 'stages', fn))
  ]);
  const rawBosses = readJson<RawBossesFile>(path.join(cdir, 'bosses.json'));

  const exDir = path.join(cdir, 'exercises');
  const rawExercises: Array<[string, RawExercisesFile]> = [];
  if (fs.existsSync(exDir)) {
    for (const fn of stageFiles) {
      const p = path.join(exDir, fn);
      if (fs.existsSync(p)) {
        rawExercises.push([fn, readJson<RawExercisesFile>(p)]);
      }
    }
  }

  const cePath = path.join(cdir, 'counterexamples.json');
  const hasCe = fs.existsSync(cePath);
  const rawCe: RawCounterexamplesFile = hasCe
    ? readJson<RawCounterexamplesFile>(cePath)
    : { counterexamples: [] };

  const canonical = {
    meta: cloneJson(rawMeta),
    stages: cloneJson(rawStages),
    bosses: cloneJson(rawBosses),
    exercises: cloneJson(rawExercises),
    counterexamples: cloneJson(rawCe)
  };

  const meta = cloneJson(rawMeta);
  const stages = cloneJson(rawStages);
  const bosses = cloneJson(rawBosses);
  const exercises = cloneJson(rawExercises);
  const counterexamples = cloneJson(rawCe);

  const overlayErrors: string[] = [];
  const localesRoot = path.join(cdir, 'locales');
  const hasLocalesDir = fs.existsSync(localesRoot);

  const expectedRelPaths = new Set<string>(['course.json', 'bosses.json']);
  if (hasCe) expectedRelPaths.add('counterexamples.json');
  for (const [fn] of stages) expectedRelPaths.add(`stages/${fn}`);
  for (const [fn] of exercises) expectedRelPaths.add(`exercises/${fn}`);

  if (hasLocalesDir) {
    const allowedSet = new Set<string>(TRANSLATION_LOCALES);
    for (const entry of fs.readdirSync(localesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || !allowedSet.has(entry.name)) {
        overlayErrors.push(
          `${name}/locales/${entry.name}: unexpected entry (allowed locale dirs: ${JSON.stringify(TRANSLATION_LOCALES)})`
        );
      }
    }

    const stageMap = new Map(stages);
    const exMap = new Map(exercises);

    for (const loc of TRANSLATION_LOCALES) {
      const ldir = path.join(localesRoot, loc);
      if (!fs.existsSync(ldir)) continue;

      for (const rel of listJsonRelative(ldir)) {
        if (!expectedRelPaths.has(rel)) {
          overlayErrors.push(
            `${name}/locales/${loc}/${rel}: orphan overlay file with no matching canonical JSON`
          );
        }
      }

      const pCourse = path.join(ldir, 'course.json');
      if (fs.existsSync(pCourse)) {
        mergeLocaleOverlay(meta, readJson(pCourse), loc, `${name}/locales/${loc}/course.json`, overlayErrors);
      }

      const pBosses = path.join(ldir, 'bosses.json');
      if (fs.existsSync(pBosses)) {
        mergeLocaleOverlay(bosses, readJson(pBosses), loc, `${name}/locales/${loc}/bosses.json`, overlayErrors);
      }

      const pCe = path.join(ldir, 'counterexamples.json');
      if (fs.existsSync(pCe) && hasCe) {
        mergeLocaleOverlay(
          counterexamples,
          readJson(pCe),
          loc,
          `${name}/locales/${loc}/counterexamples.json`,
          overlayErrors
        );
      }

      for (const fn of stageFiles) {
        const pSt = path.join(ldir, 'stages', fn);
        if (fs.existsSync(pSt) && stageMap.has(fn)) {
          mergeLocaleOverlay(
            stageMap.get(fn),
            readJson(pSt),
            loc,
            `${name}/locales/${loc}/stages/${fn}`,
            overlayErrors
          );
        }

        const pEx = path.join(ldir, 'exercises', fn);
        if (fs.existsSync(pEx) && exMap.has(fn)) {
          mergeLocaleOverlay(
            exMap.get(fn),
            readJson(pEx),
            loc,
            `${name}/locales/${loc}/exercises/${fn}`,
            overlayErrors
          );
        }
      }
    }
  }

  return {
    name,
    meta,
    stages,
    bosses,
    exercises,
    counterexamples,
    canonical,
    hasLocalesDir,
    overlayErrors
  };
}

export function assembleCourse(files: LoadedCourseFiles): CourseData {
  return assembleCourseFromRaw({
    meta: files.meta,
    stages: files.stages.map(([, st]) => st),
    bosses: files.bosses,
    exercises: files.exercises.map(([, ex]) => ex),
    counterexamples: files.counterexamples
  });
}

export function loadCourse(name: string): CourseData {
  return assembleCourse(loadCourseFiles(name));
}
