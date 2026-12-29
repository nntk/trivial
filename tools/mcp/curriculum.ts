import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assembleCourseFromRaw,
  mergeLocaleOverlay,
  type RawBossesFile,
  type RawCounterexamplesFile,
  type RawCourseMeta,
  type RawExercisesFile,
  type RawStageFile,
  type TranslationLocale
} from '../../src/data/courseAssembly.ts';
import {
  getUnlockedStageIds,
  isExerciseDue
} from '../../src/data/progressionRules.ts';
import type {
  CourseData,
  CourseProgressState,
  Locale,
  MathCard,
  PracticeExercise,
  ProofBoss
} from '../../src/types.ts';
import { readJsonFile } from './store.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTENT_DIR = path.join(ROOT, 'content');

function loadCourseWithOverlay(courseSlug: string, locale: Locale): CourseData {
  const courseDir = path.join(CONTENT_DIR, courseSlug);
  const meta = readJsonFile<RawCourseMeta>(path.join(courseDir, 'course.json'));
  const stages = meta.stageFiles.map((fn) =>
    readJsonFile<RawStageFile>(path.join(courseDir, 'stages', fn))
  );
  const exercises = meta.stageFiles.map((fn) => {
    const p = path.join(courseDir, 'exercises', fn);
    return fs.existsSync(p) ? readJsonFile<RawExercisesFile>(p) : { exercises: [] };
  });
  const bossesPath = path.join(courseDir, 'bosses.json');
  const bosses = fs.existsSync(bossesPath) ? readJsonFile<RawBossesFile>(bossesPath) : {};
  const cePath = path.join(courseDir, 'counterexamples.json');
  const counterexamples = fs.existsSync(cePath)
    ? readJsonFile<RawCounterexamplesFile>(cePath)
    : {};

  if (locale !== 'de') {
    const loc = locale as TranslationLocale;
    const locDir = path.join(courseDir, 'locales', loc);
    if (fs.existsSync(locDir)) {
      const ovMeta = path.join(locDir, 'course.json');
      if (fs.existsSync(ovMeta)) mergeLocaleOverlay(meta, readJsonFile<unknown>(ovMeta), loc);
      meta.stageFiles.forEach((fn, idx) => {
        const sp = path.join(locDir, 'stages', fn);
        if (fs.existsSync(sp)) mergeLocaleOverlay(stages[idx], readJsonFile<unknown>(sp), loc);
        const ep = path.join(locDir, 'exercises', fn);
        if (fs.existsSync(ep)) mergeLocaleOverlay(exercises[idx], readJsonFile<unknown>(ep), loc);
      });
      const ovBosses = path.join(locDir, 'bosses.json');
      if (fs.existsSync(ovBosses)) mergeLocaleOverlay(bosses, readJsonFile<unknown>(ovBosses), loc);
      const ovCe = path.join(locDir, 'counterexamples.json');
      if (fs.existsSync(ovCe)) mergeLocaleOverlay(counterexamples, readJsonFile<unknown>(ovCe), loc);
    }
  }
  return assembleCourseFromRaw({ meta, stages, bosses, exercises, counterexamples });
}

const cachedCoursesByLocale = new Map<Locale, CourseData[]>();

export function loadAllCourses(locale: Locale = 'de'): CourseData[] {
  const safeLocale: Locale =
    locale === 'en' || locale === 'fr' || locale === 'it' ? locale : 'de';
  const hit = cachedCoursesByLocale.get(safeLocale);
  if (hit) return hit;
  const slugs = fs
    .readdirSync(CONTENT_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(CONTENT_DIR, d.name, 'course.json')))
    .map((d) => d.name)
    .sort();
  const loaded = slugs.map((slug) => loadCourseWithOverlay(slug, safeLocale));
  cachedCoursesByLocale.set(safeLocale, loaded);
  return loaded;
}

export function resolveCourse(courseId: string | undefined, locale: Locale): CourseData {
  const courses = loadAllCourses(locale);
  if (courseId) {
    const found = courses.find((c) => c.courseId === courseId);
    if (found) return found;
  }
  return courses[0];
}

export function getLocalized(
  map: Partial<Record<Locale, string>> | undefined,
  locale: Locale
): string {
  if (!map) return '';
  return map[locale] || map.de || map.en || '';
}

export function getCardTitle(card: MathCard, locale: Locale): string {
  const txt = card.text[locale] || card.text.de || card.text.en;
  return txt?.title || card.id;
}

export function getCardShortDesc(card: MathCard, locale: Locale): string {
  const txt = card.text[locale] || card.text.de || card.text.en;
  return txt?.shortDesc || '';
}

export function summarizeProgress(
  course: CourseData,
  progress: CourseProgressState | undefined,
  locale: Locale
) {
  const unlocked = new Set(progress?.unlockedIds || []);
  const solved = new Set(progress?.solvedExerciseIds || []);
  const defeated = new Set(progress?.defeatedBossIds || []);
  const mastery = progress?.exerciseMastery || {};
  const misconceptions = Object.entries(progress?.misconceptionLog || {})
    .filter(([, r]) => r && r.count > 0)
    .map(([tag, r]) => ({ tag, count: r?.count ?? 0, lastSeenAt: r?.lastSeenAt ?? 0 }))
    .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt);

  const now = Date.now();
  const unlockedStageIds = getUnlockedStageIds(
    course,
    unlocked,
    Boolean(progress?.sandboxMode)
  );
  const dueExercises = course.exercises.filter(
    (ex) => unlockedStageIds.has(ex.stageId) && isExerciseDue(mastery[ex.id], now)
  );

  const chapters = course.chapterStages.map((st) => {
    const stEx = course.exercises.filter((e) => e.stageId === st.id);
    const stSolved = stEx.filter((e) => solved.has(e.id)).length;
    const stThmUnlocked = st.theoremIds.filter((id) => unlocked.has(id)).length;
    return {
      stageId: st.id,
      title: getLocalized(st.shortTitle, locale),
      semesterWeeks: st.semesterWeeks || [],
      theoremsUnlocked: `${stThmUnlocked}/${st.theoremIds.length}`,
      exercisesSolved: `${stSolved}/${stEx.length}`
    };
  });

  return {
    courseId: course.courseId,
    title: getLocalized(course.title, locale),
    notationHint: course.notationHint,
    xp: progress?.xp ?? 0,
    semesterWeek: progress?.semesterWeek ?? null,
    unlockedCards: unlocked.size,
    solvedExercises: `${solved.size}/${course.exercises.length}`,
    defeatedBosses: `${defeated.size}/${course.bosses.length}`,
    dueExercisesCount: dueExercises.length,
    dueExerciseIds: dueExercises.slice(0, 12).map((e) => e.id),
    misconceptions,
    chapters
  };
}

export function formatExerciseDetail(ex: PracticeExercise, locale: Locale) {
  return {
    id: ex.id,
    stageId: ex.stageId,
    difficulty: ex.difficulty,
    kind: ex.kind,
    title: getLocalized(ex.title, locale),
    prompt: getLocalized(ex.prompt, locale),
    relatedCardIds: ex.relatedCardIds,
    hints: ex.hints.map((h) => getLocalized(h, locale)),
    solution: getLocalized(ex.solution, locale),
    rubric: ex.rubric
      ? {
          maxPoints: ex.rubric.maxPoints,
          criteria: ex.rubric.criteria.map((c) => ({
            id: c.id,
            points: c.points,
            label: getLocalized(c.label, locale),
            misconceptionTag: c.misconceptionTag
          })),
          commonMistakes: (ex.rubric.commonMistakes || []).map((m) => ({
            id: m.id,
            fatal: m.fatal,
            label: getLocalized(m.label, locale),
            misconceptionTag: m.misconceptionTag
          }))
        }
      : null,
    leanVerification: ex.verification
      ? { theoremName: ex.verification.theoremName, engine: ex.verification.engine }
      : null
  };
}

export function computeLivePrerequisites(params: {
  course: CourseData;
  progress: CourseProgressState | undefined;
  activeExercise: PracticeExercise | null;
  activeCard: MathCard | null;
  activeBoss: ProofBoss | null;
  locale: Locale;
}) {
  const { course, progress, activeExercise, activeCard, activeBoss, locale } = params;
  const unlockedSet = new Set(progress?.unlockedIds || []);
  const incoming = new Map<string, string[]>();
  for (const r of course.recipes) {
    if (!incoming.has(r.outputCardId)) incoming.set(r.outputCardId, []);
    incoming.get(r.outputCardId)!.push(r.inputs[0], r.inputs[1]);
  }
  const seeds: string[] = [];
  const excludeSelf = new Set<string>();
  if (activeExercise) {
    seeds.push(...activeExercise.relatedCardIds);
  } else if (activeCard) {
    excludeSelf.add(activeCard.id);
    seeds.push(...(incoming.get(activeCard.id) || []));
  } else if (activeBoss) {
    seeds.push(...activeBoss.requiredTheoremIds);
  }
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [];
  for (const sid of seeds) {
    if (!visited.has(sid) && !excludeSelf.has(sid)) {
      visited.add(sid);
      queue.push({ id: sid, depth: 0 });
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= 3) continue;
    for (const prev of incoming.get(cur.id) || []) {
      if (!visited.has(prev) && !excludeSelf.has(prev)) {
        visited.add(prev);
        queue.push({ id: prev, depth: cur.depth + 1 });
      }
    }
  }
  const weakCardFromExercises = new Set<string>();
  const exerciseMastery = progress?.exerciseMastery || {};
  for (const ex of course.exercises) {
    const rec = exerciseMastery[ex.id];
    if (
      rec &&
      (rec.level === 'attempted' ||
        rec.confidence === 'again' ||
        (rec.attempts > 0 &&
          rec.level !== 'mastered' &&
          rec.streak < 2 &&
          rec.correctCount / rec.attempts < 0.5))
    ) {
      for (const cid of ex.relatedCardIds) {
        weakCardFromExercises.add(cid);
      }
    }
  }
  const priority: Record<'locked' | 'weak' | 'known', number> = {
    locked: 0,
    weak: 1,
    known: 2
  };
  return Array.from(visited)
    .map((cid) => course.cards.find((c) => c.id === cid))
    .filter((c): c is MathCard => Boolean(c && c.category !== 'auxiliary'))
    .map((c) => {
      const status: 'locked' | 'weak' | 'known' = !unlockedSet.has(c.id)
        ? 'locked'
        : progress?.cardRecall?.[c.id]?.lastRating === 'again' ||
          weakCardFromExercises.has(c.id)
        ? 'weak'
        : 'known';
      return {
        cardId: c.id,
        title: getCardTitle(c, locale),
        chapterRef: c.chapterRef,
        status
      };
    })
    .sort((a, b) => priority[a.status] - priority[b.status])
    .slice(0, 10);
}
