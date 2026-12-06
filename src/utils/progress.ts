import type {
  CardRecallRecord,
  CourseData,
  CourseProgressState,
  DailyActivityEntry,
  ExamHistoryEntry,
  ExerciseMasteryRecord,
  Locale,
  MasteryLevel,
  SelfCheckConfidence
} from '../types';
import { getCourseIndex } from './courseIndex';

export interface PersistedProgress extends CourseProgressState {
  locale?: Locale;
}

const VALID_LEVELS = new Set<MasteryLevel>([
  'not_started',
  'attempted',
  'familiar',
  'proficient',
  'mastered'
]);

export function getHighestUnlockedStageIndex(
  course: CourseData,
  unlockedIds: Iterable<string>,
  sandboxMode: boolean
): number {
  const stages = course.chapterStages;
  if (stages.length === 0) return 0;
  if (sandboxMode) return stages.length - 1;
  const unlockedSet = new Set(unlockedIds);
  let idx = 0;
  while (
    idx < stages.length - 1 &&
    stages[idx].theoremIds.every((tid) => unlockedSet.has(tid))
  ) {
    idx += 1;
  }
  return idx;
}

export function computeEffectiveUnlockedIds(
  course: CourseData,
  rawIds: Iterable<string>,
  sandboxMode: boolean
): string[] {
  const { cardById } = getCourseIndex(course);
  const discovered = new Set<string>();
  for (const id of rawIds) {
    if (!Object.prototype.hasOwnProperty.call(cardById, id)) continue;
    const c = cardById[id];
    if (c && !c.isStarter && c.category !== 'auxiliary') {
      discovered.add(id);
    }
  }
  const highestStageIdx = getHighestUnlockedStageIndex(course, discovered, sandboxMode);
  const effective = new Set<string>();
  course.chapterStages.forEach((stage, idx) => {
    const hasDiscoveredInStage = stage.theoremIds.some((tid) => discovered.has(tid));
    if (sandboxMode || idx <= highestStageIdx || hasDiscoveredInStage) {
      stage.starterCardIds.forEach((sid) => {
        if (Object.prototype.hasOwnProperty.call(cardById, sid)) effective.add(sid);
      });
    }
  });
  discovered.forEach((tid) => effective.add(tid));
  return Array.from(effective);
}

export function createEmptyCourseProgress(
  course: CourseData,
  sandboxMode: boolean = false
): CourseProgressState {
  return {
    unlockedIds: computeEffectiveUnlockedIds(course, [], sandboxMode),
    defeatedBossIds: [],
    solvedExerciseIds: [],
    solvedCounterexampleKeys: [],
    sandboxMode,
    exerciseMastery: {},
    cardRecall: {},
    xp: 0,
    comboStreak: 0,
    bestCombo: 0,
    dailyActivity: {},
    examHistory: []
  };
}

/** Pure sanitizer & v2->v3 migrator for any raw persisted course progress object. */
export function sanitizeCourseProgress(
  course: CourseData,
  rawObj: unknown,
  now: number = Date.now()
): PersistedProgress {
  const empty = createEmptyCourseProgress(course, false);
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return { ...empty, locale: course.defaultLocale };
  }

  const parsed = rawObj as Record<string, unknown>;
  const validBossIds = new Set(course.bosses.map((b) => b.id));
  const validExerciseIds = new Set(course.exercises.map((e) => e.id));
  const validCounterexampleKeys = new Set<string>();
  (course.counterexampleDrills || []).forEach((d) => {
    d.hypotheses.forEach((h) => validCounterexampleKeys.add(`${d.id}:${h.id}`));
  });

  const sandboxMode = Boolean(parsed.sandboxMode);
  const rawIds: string[] = Array.isArray(parsed.unlockedIds)
    ? parsed.unlockedIds.filter((id): id is string => typeof id === 'string')
    : [];
  const effectiveUnlocked = computeEffectiveUnlockedIds(course, rawIds, sandboxMode);
  const defeated = Array.isArray(parsed.defeatedBossIds)
    ? Array.from(
        new Set(
          parsed.defeatedBossIds.filter(
            (id): id is string => typeof id === 'string' && validBossIds.has(id)
          )
        )
      )
    : [];
  const solvedExercises = Array.isArray(parsed.solvedExerciseIds)
    ? Array.from(
        new Set(
          parsed.solvedExerciseIds.filter(
            (id): id is string => typeof id === 'string' && validExerciseIds.has(id)
          )
        )
      )
    : [];
  const solvedCounterexampleKeys = Array.isArray(parsed.solvedCounterexampleKeys)
    ? Array.from(
        new Set(
          parsed.solvedCounterexampleKeys.filter(
            (k): k is string =>
              typeof k === 'string' &&
              k.length > 0 &&
              k.length <= 160 &&
              (validCounterexampleKeys.size === 0 || validCounterexampleKeys.has(k))
          )
        )
      )
    : [];

  // Migrate or load v3 exerciseMastery
  const exerciseMastery: Record<string, ExerciseMasteryRecord> = {};
  if (
    parsed.exerciseMastery &&
    typeof parsed.exerciseMastery === 'object' &&
    !Array.isArray(parsed.exerciseMastery)
  ) {
    for (const [exId, rec] of Object.entries(parsed.exerciseMastery as Record<string, unknown>)) {
      if (!validExerciseIds.has(exId) || !rec || typeof rec !== 'object' || Array.isArray(rec)) {
        continue;
      }
      const r = rec as Partial<ExerciseMasteryRecord>;
      const level: MasteryLevel =
        r.level && VALID_LEVELS.has(r.level) ? r.level : 'not_started';
      const confidence: SelfCheckConfidence | undefined =
        r.confidence === 'again' || r.confidence === 'good' || r.confidence === 'easy'
          ? r.confidence
          : undefined;
      const defaultAttempts = level === 'not_started' ? 0 : 1;
      exerciseMastery[exId] = {
        level,
        attempts: Number.isFinite(r.attempts) ? Math.max(0, Number(r.attempts)) : defaultAttempts,
        correctCount: Number.isFinite(r.correctCount) ? Math.max(0, Number(r.correctCount)) : 0,
        streak: Number.isFinite(r.streak) ? Math.max(0, Number(r.streak)) : 0,
        hintsUsed: Number.isFinite(r.hintsUsed) ? Math.max(0, Number(r.hintsUsed)) : 0,
        lastPracticedAt: Number.isFinite(r.lastPracticedAt) ? Number(r.lastPracticedAt) : now,
        nextReviewAt: Number.isFinite(r.nextReviewAt) ? Number(r.nextReviewAt) : now,
        ...(confidence ? { confidence } : {})
      };
    }
  }

  // Backfill v2 solvedExerciseIds into familiar mastery records if missing
  solvedExercises.forEach((exId: string) => {
    if (!exerciseMastery[exId]) {
      exerciseMastery[exId] = {
        level: 'familiar',
        attempts: 1,
        correctCount: 1,
        streak: 1,
        hintsUsed: 0,
        lastPracticedAt: now,
        nextReviewAt: now + 24 * 60 * 60 * 1000
      };
    }
  });

  // Ensure solvedExerciseIds stays in sync with mastery records >= familiar
  const syncedSolvedSet = new Set<string>(solvedExercises);
  for (const [exId, rec] of Object.entries(exerciseMastery)) {
    if (rec.level === 'familiar' || rec.level === 'proficient' || rec.level === 'mastered') {
      syncedSolvedSet.add(exId);
    } else {
      syncedSolvedSet.delete(exId);
    }
  }

  const allTheoremSet = new Set(course.chapterStages.flatMap((st) => st.theoremIds));
  const discoveredTheoremsCount = effectiveUnlocked.filter((id) => allTheoremSet.has(id)).length;
  const migratedXp =
    discoveredTheoremsCount * 25 + syncedSolvedSet.size * 30 + defeated.length * 150;
  const xp = Number.isFinite(parsed.xp) ? Math.max(0, Number(parsed.xp)) : migratedXp;
  const comboStreak = Number.isFinite(parsed.comboStreak)
    ? Math.max(0, Number(parsed.comboStreak))
    : 0;
  const bestCombo = Number.isFinite(parsed.bestCombo)
    ? Math.max(comboStreak, Number(parsed.bestCombo))
    : comboStreak;

  const dailyActivity: Record<string, DailyActivityEntry> = {};
  const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
  if (
    parsed.dailyActivity &&
    typeof parsed.dailyActivity === 'object' &&
    !Array.isArray(parsed.dailyActivity)
  ) {
    const validDays = Object.entries(parsed.dailyActivity as Record<string, unknown>)
      .filter(([dayKey, entry]) => DAY_KEY_RE.test(dayKey) && entry && typeof entry === 'object' && !Array.isArray(entry))
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-365);
    for (const [dayKey, entry] of validDays) {
      const e = entry as Partial<DailyActivityEntry>;
      dailyActivity[dayKey] = {
        xp: Number.isFinite(e.xp) ? Math.max(0, Number(e.xp)) : 0,
        solved: Number.isFinite(e.solved) ? Math.max(0, Number(e.solved)) : 0
      };
    }
  }

  const examHistory: ExamHistoryEntry[] = [];
  if (Array.isArray(parsed.examHistory)) {
    for (const h of (parsed.examHistory as unknown[]).slice(-30)) {
      if (!h || typeof h !== 'object' || Array.isArray(h)) continue;
      const r = h as Record<string, unknown>;
      if (
        !Number.isFinite(r.timestamp) ||
        (r.mode !== 'mock' && r.mode !== 'mastery') ||
        !Number.isFinite(r.correct) ||
        !Number.isFinite(r.total) ||
        !Number.isFinite(r.xpEarned)
      ) {
        continue;
      }
      const cleanEntry: ExamHistoryEntry = {
        timestamp: Number(r.timestamp),
        mode: r.mode,
        correct: Math.max(0, Math.floor(Number(r.correct))),
        total: Math.max(0, Math.floor(Number(r.total))),
        xpEarned: Math.max(0, Number(r.xpEarned))
      };
      if (Number.isFinite(r.pointsEarned)) {
        cleanEntry.pointsEarned = Math.max(0, Number(r.pointsEarned));
      }
      if (Number.isFinite(r.pointsMax)) {
        cleanEntry.pointsMax = Math.max(0, Number(r.pointsMax));
      }
      if (Number.isFinite(r.swissGrade)) {
        cleanEntry.swissGrade = Math.min(6, Math.max(1, Number(r.swissGrade)));
      }
      examHistory.push(cleanEntry);
    }
  }

  const validCardIds = new Set(course.cards.map((c) => c.id));
  const cardRecall: Record<string, CardRecallRecord> = {};
  if (
    parsed.cardRecall &&
    typeof parsed.cardRecall === 'object' &&
    !Array.isArray(parsed.cardRecall)
  ) {
    for (const [cid, rec] of Object.entries(parsed.cardRecall as Record<string, unknown>)) {
      if (!validCardIds.has(cid) || !rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      const r = rec as Partial<CardRecallRecord>;
      const rating: SelfCheckConfidence =
        r.lastRating === 'again' || r.lastRating === 'good' || r.lastRating === 'easy'
          ? r.lastRating
          : 'good';
      cardRecall[cid] = {
        streak: Number.isFinite(r.streak) ? Math.max(0, Number(r.streak)) : 0,
        intervalDays: Number.isFinite(r.intervalDays) ? Math.max(0, Number(r.intervalDays)) : 1,
        lastReviewedAt: Number.isFinite(r.lastReviewedAt) ? Number(r.lastReviewedAt) : now,
        nextReviewAt: Number.isFinite(r.nextReviewAt) ? Number(r.nextReviewAt) : now,
        lastRating: rating
      };
    }
  }

  const loc: Locale =
    parsed.locale === 'en' ||
    parsed.locale === 'de' ||
    parsed.locale === 'fr' ||
    parsed.locale === 'it'
      ? parsed.locale
      : course.defaultLocale;

  return {
    unlockedIds: effectiveUnlocked,
    defeatedBossIds: defeated,
    solvedExerciseIds: Array.from(syncedSolvedSet),
    solvedCounterexampleKeys,
    sandboxMode,
    exerciseMastery,
    cardRecall,
    xp,
    comboStreak,
    bestCombo,
    dailyActivity,
    examHistory,
    locale: loc
  };
}

export function loadCourseProgress(course: CourseData): PersistedProgress {
  const empty = createEmptyCourseProgress(course, false);
  try {
    const raw = localStorage.getItem(course.courseId);
    if (!raw) {
      return { ...empty, locale: course.defaultLocale };
    }
    return sanitizeCourseProgress(course, JSON.parse(raw));
  } catch (_err) {
    return { ...empty, locale: course.defaultLocale };
  }
}

export function saveCourseProgress(courseId: string, progress: PersistedProgress) {
  try {
    localStorage.setItem(courseId, JSON.stringify(progress));
  } catch (_err) {
    // Ignore storage quota / privacy mode errors gracefully
  }
}

export function exportAllProgressJson(
  courses: CourseData[],
  progressByCourse: Record<string, CourseProgressState>,
  locale: Locale
): string {
  const payload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    locale,
    courses: Object.fromEntries(
      courses.map((c) => [c.courseId, progressByCourse[c.courseId] || createEmptyCourseProgress(c)])
    )
  };
  return JSON.stringify(payload, null, 2);
}

/** Pure parser for imported backup JSON (no hidden localStorage side effects). */
export function parseImportedProgressJson(
  rawJson: string,
  courses: CourseData[]
): { progressByCourse: Record<string, CourseProgressState>; locale?: Locale } | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      !parsed.courses ||
      typeof parsed.courses !== 'object' ||
      Array.isArray(parsed.courses)
    ) {
      return null;
    }
    const out: Record<string, CourseProgressState> = {};
    courses.forEach((c) => {
      if (!Object.prototype.hasOwnProperty.call(parsed.courses, c.courseId)) return;
      const saved = parsed.courses[c.courseId];
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        const sanitized = sanitizeCourseProgress(c, { ...saved, locale: parsed.locale });
        const { locale: _loc, ...rest } = sanitized;
        out[c.courseId] = rest;
      }
    });
    if (Object.keys(out).length === 0) return null;
    const locale: Locale | undefined =
      parsed.locale === 'de' ||
      parsed.locale === 'en' ||
      parsed.locale === 'fr' ||
      parsed.locale === 'it'
        ? parsed.locale
        : undefined;
    return { progressByCourse: out, locale };
  } catch (_e) {
    return null;
  }
}
