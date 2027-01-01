import type {
  CardRecallRecord,
  CourseData,
  CourseProgressState,
  DailyActivityEntry,
  ExamHistoryEntry,
  ExerciseMasteryRecord,
  FlashcardMasteryStage,
  GuidedProofTier,
  Locale,
  MasteryLevel,
  MisconceptionRecord,
  MisconceptionTag,
  SelfCheckConfidence
} from '../types';
import { getCourseIndex } from './courseIndex';
import { getHighestUnlockedStageIndex } from '../data/progressionRules';

export { getHighestUnlockedStageIndex };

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

const VALID_MISCONCEPTION_TAGS = new Set<MisconceptionTag>([
  'quantifier_order',
  'missing_hypothesis',
  'domain_or_char_edge_case',
  'algebraic_bound',
  'converse_confusion',
  'logical_negation'
]);

const VALID_GUIDED_TIERS = new Set<GuidedProofTier>(['scaffolded', 'faded', 'blank_page']);
const MAX_VISUAL_CHALLENGES = 200;
const MAX_RECENT_MISCONCEPTION_SOURCES = 8;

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
    missedCounterexampleKeys: [],
    sandboxMode,
    exerciseMastery: {},
    cardRecall: {},
    misconceptionLog: {},
    flashcardStageByCard: {},
    guidedTierByExercise: {},
    completedVisualChallenges: [],
    semesterWeek: null,
    xp: 0,
    comboStreak: 0,
    bestCombo: 0,
    dailyActivity: {},
    examHistory: []
  };
}

const MAX_VALID_TIMESTAMP_MS = Date.UTC(2100, 0, 1);
const MAX_COUNTEREXAMPLE_KEYS = 500;
const MAX_EXERCISE_MASTERY_ENTRIES = 2000;
const MAX_XP = 10_000_000;
const MAX_COMBO = 10_000;
const SUPPORTED_EXPORT_MAX_VERSION = 4;
const MAX_UNKNOWN_COURSES = 32;
const MAX_UNKNOWN_COURSE_BYTES = 512_000;
const SAFE_COURSE_ID_RE = /^[a-zA-Z0-9._:-]{1,120}$/;
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type UnknownCoursesMap = Record<string, Record<string, unknown>>;
export const UNKNOWN_COURSES_STORAGE_KEY = 'trivial_unknown_courses_v1';

function stripDangerousKeys(val: unknown, depth: number = 0): unknown {
  if (val === null || typeof val !== 'object') return val;
  if (depth > 20) return undefined;
  if (Array.isArray(val)) {
    return val
      .map((item) => stripDangerousKeys(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(k)) continue;
    const cleaned = stripDangerousKeys(v, depth + 1);
    if (cleaned !== undefined) out[k] = cleaned;
  }
  return out;
}

/**
 * Sanitizes unrecognized course progress objects (from newer/archived Trivial builds)
 * so they can be preserved across sync/backup without prototype pollution or unbounded bloat.
 */
export function sanitizeUnknownCoursesMap(
  raw: unknown,
  excludeCourseIds?: ReadonlySet<string>
): UnknownCoursesMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: UnknownCoursesMap = {};
  let count = 0;
  for (const [cid, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_UNKNOWN_COURSES) break;
    if (
      FORBIDDEN_OBJECT_KEYS.has(cid) ||
      !SAFE_COURSE_ID_RE.test(cid) ||
      excludeCourseIds?.has(cid)
    ) {
      continue;
    }
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const cleaned = stripDangerousKeys(val) as Record<string, unknown>;
    try {
      if (JSON.stringify(cleaned).length > MAX_UNKNOWN_COURSE_BYTES) continue;
    } catch {
      continue;
    }
    out[cid] = cleaned;
    count += 1;
  }
  return out;
}

export function loadUnknownCoursesProgress(): UnknownCoursesMap {
  try {
    const raw = localStorage.getItem(UNKNOWN_COURSES_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeUnknownCoursesMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveUnknownCoursesProgress(map: UnknownCoursesMap): boolean {
  try {
    const cleaned = sanitizeUnknownCoursesMap(map);
    if (Object.keys(cleaned).length === 0) {
      localStorage.removeItem(UNKNOWN_COURSES_STORAGE_KEY);
    } else {
      localStorage.setItem(UNKNOWN_COURSES_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return true;
  } catch {
    return false;
  }
}

function clampTimestamp(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  if (raw < 0 || raw > MAX_VALID_TIMESTAMP_MS) return fallback;
  return Math.floor(raw);
}

function isValidCalendarDayKey(dayKey: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2020 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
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
  const detailsReady = course.detailsLoaded !== false;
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
            (id): id is string =>
              typeof id === 'string' &&
              id.length > 0 &&
              id.length <= 160 &&
              (!detailsReady || validBossIds.has(id))
          )
        )
      )
    : [];
  const solvedExercises = Array.isArray(parsed.solvedExerciseIds)
    ? Array.from(
        new Set(
          parsed.solvedExerciseIds.filter(
            (id): id is string =>
              typeof id === 'string' &&
              id.length > 0 &&
              id.length <= 160 &&
              (!detailsReady || validExerciseIds.has(id))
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
              (!detailsReady || validCounterexampleKeys.size === 0 || validCounterexampleKeys.has(k))
          )
        )
      ).slice(0, MAX_COUNTEREXAMPLE_KEYS)
    : [];
  const missedCounterexampleKeys = Array.isArray(parsed.missedCounterexampleKeys)
    ? Array.from(
        new Set(
          parsed.missedCounterexampleKeys.filter(
            (k): k is string =>
              typeof k === 'string' &&
              k.length > 0 &&
              k.length <= 160 &&
              (!detailsReady || validCounterexampleKeys.size === 0 || validCounterexampleKeys.has(k))
          )
        )
      ).slice(0, MAX_COUNTEREXAMPLE_KEYS)
    : [];

  // Migrate or load v3 exerciseMastery
  const exerciseMastery: Record<string, ExerciseMasteryRecord> = {};
  if (
    parsed.exerciseMastery &&
    typeof parsed.exerciseMastery === 'object' &&
    !Array.isArray(parsed.exerciseMastery)
  ) {
    let masteryCount = 0;
    for (const [exId, rec] of Object.entries(parsed.exerciseMastery as Record<string, unknown>)) {
      if (masteryCount >= MAX_EXERCISE_MASTERY_ENTRIES) break;
      if (
        exId.length === 0 ||
        exId.length > 160 ||
        (detailsReady && !validExerciseIds.has(exId)) ||
        exId === '__proto__' ||
        exId === 'constructor' ||
        exId === 'prototype' ||
        !rec ||
        typeof rec !== 'object' ||
        Array.isArray(rec)
      ) {
        continue;
      }
      masteryCount += 1;
      const r = rec as Partial<ExerciseMasteryRecord>;
      const level: MasteryLevel =
        r.level && VALID_LEVELS.has(r.level) ? r.level : 'not_started';
      const confidence: SelfCheckConfidence | undefined =
        r.confidence === 'again' || r.confidence === 'good' || r.confidence === 'easy'
          ? r.confidence
          : undefined;
      const defaultAttempts = level === 'not_started' ? 0 : 1;
      const attempts = Number.isFinite(r.attempts)
        ? Math.max(0, Math.floor(Number(r.attempts)))
        : defaultAttempts;
      const correctCount = Number.isFinite(r.correctCount)
        ? Math.min(attempts, Math.max(0, Math.floor(Number(r.correctCount))))
        : 0;
      const streak = Number.isFinite(r.streak)
        ? Math.min(correctCount, Math.max(0, Math.floor(Number(r.streak))))
        : 0;
      const easeFactor =
        Number.isFinite(r.easeFactor)
          ? Math.min(3.0, Math.max(1.3, Number(r.easeFactor)))
          : undefined;
      exerciseMastery[exId] = {
        level,
        attempts,
        correctCount,
        streak,
        hintsUsed: Number.isFinite(r.hintsUsed) ? Math.max(0, Math.floor(Number(r.hintsUsed))) : 0,
        lastPracticedAt: clampTimestamp(r.lastPracticedAt, now),
        nextReviewAt: clampTimestamp(r.nextReviewAt, now),
        ...(easeFactor !== undefined ? { easeFactor } : {}),
        ...(confidence ? { confidence } : {})
      };
    }
  }

  const updatedAt =
    typeof parsed.updatedAt === 'number' &&
    Number.isFinite(parsed.updatedAt) &&
    parsed.updatedAt > 0 &&
    parsed.updatedAt <= MAX_VALID_TIMESTAMP_MS
      ? Math.floor(parsed.updatedAt)
      : undefined;

  // Backfill v2 solvedExerciseIds into familiar mastery records if missing.
  // Use deterministic legacy timestamp (updatedAt ?? 0, never Date.now()) so real
  // timestamped v3/v4 records always win during cross-device merge and fingerprints stay stable.
  const legacyTs = updatedAt ?? 0;
  solvedExercises.forEach((exId: string) => {
    if (!exerciseMastery[exId]) {
      exerciseMastery[exId] = {
        level: 'familiar',
        attempts: 1,
        correctCount: 1,
        streak: 1,
        hintsUsed: 0,
        lastPracticedAt: legacyTs,
        nextReviewAt: legacyTs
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
  const xp = Number.isFinite(parsed.xp)
    ? Math.min(MAX_XP, Math.max(0, Math.floor(Number(parsed.xp))))
    : migratedXp;
  const comboStreak = Number.isFinite(parsed.comboStreak)
    ? Math.min(MAX_COMBO, Math.max(0, Math.floor(Number(parsed.comboStreak))))
    : 0;
  const bestCombo = Number.isFinite(parsed.bestCombo)
    ? Math.min(MAX_COMBO, Math.max(comboStreak, Math.floor(Number(parsed.bestCombo))))
    : comboStreak;

  const dailyActivity: Record<string, DailyActivityEntry> = {};
  if (
    parsed.dailyActivity &&
    typeof parsed.dailyActivity === 'object' &&
    !Array.isArray(parsed.dailyActivity)
  ) {
    const validDays = Object.entries(parsed.dailyActivity as Record<string, unknown>)
      .filter(
        ([dayKey, entry]) =>
          isValidCalendarDayKey(dayKey) &&
          entry &&
          typeof entry === 'object' &&
          !Array.isArray(entry)
      )
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-365);
    for (const [dayKey, entry] of validDays) {
      const e = entry as Partial<DailyActivityEntry>;
      dailyActivity[dayKey] = {
        xp: Number.isFinite(e.xp) ? Math.max(0, Math.floor(Number(e.xp))) : 0,
        solved: Number.isFinite(e.solved) ? Math.max(0, Math.floor(Number(e.solved))) : 0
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
      const total = Math.max(0, Math.floor(Number(r.total)));
      const correct = Math.min(total, Math.max(0, Math.floor(Number(r.correct))));
      const cleanEntry: ExamHistoryEntry = {
        timestamp: clampTimestamp(r.timestamp, now),
        mode: r.mode,
        correct,
        total,
        xpEarned: Math.max(0, Math.floor(Number(r.xpEarned)))
      };
      const hasPointsMax = Number.isFinite(r.pointsMax);
      const pointsMax = hasPointsMax ? Math.max(0, Number(r.pointsMax)) : undefined;
      if (Number.isFinite(r.pointsEarned)) {
        const rawPts = Math.max(0, Number(r.pointsEarned));
        cleanEntry.pointsEarned = pointsMax !== undefined ? Math.min(pointsMax, rawPts) : rawPts;
      }
      if (pointsMax !== undefined) {
        cleanEntry.pointsMax = pointsMax;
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
      const easeFactor =
        Number.isFinite(r.easeFactor)
          ? Math.min(3.0, Math.max(1.3, Number(r.easeFactor)))
          : undefined;
      cardRecall[cid] = {
        streak: Number.isFinite(r.streak) ? Math.max(0, Math.floor(Number(r.streak))) : 0,
        intervalDays: Number.isFinite(r.intervalDays)
          ? Math.min(365, Math.max(0, Math.floor(Number(r.intervalDays))))
          : 1,
        lastReviewedAt: clampTimestamp(r.lastReviewedAt, now),
        nextReviewAt: clampTimestamp(r.nextReviewAt, now),
        ...(easeFactor !== undefined ? { easeFactor } : {}),
        lastRating: rating
      };
    }
  }

  const misconceptionLog: Partial<Record<MisconceptionTag, MisconceptionRecord>> = {};
  if (
    parsed.misconceptionLog &&
    typeof parsed.misconceptionLog === 'object' &&
    !Array.isArray(parsed.misconceptionLog)
  ) {
    for (const [tag, rec] of Object.entries(parsed.misconceptionLog as Record<string, unknown>)) {
      if (!VALID_MISCONCEPTION_TAGS.has(tag as MisconceptionTag)) continue;
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      const r = rec as Partial<MisconceptionRecord>;
      const count = Number.isFinite(r.count) ? Math.max(0, Math.floor(Number(r.count))) : 0;
      if (count === 0) continue;
      const recentSourceIds = Array.isArray(r.recentSourceIds)
        ? Array.from(
            new Set(
              r.recentSourceIds.filter(
                (id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 160
              )
            )
          ).slice(0, MAX_RECENT_MISCONCEPTION_SOURCES)
        : [];
      misconceptionLog[tag as MisconceptionTag] = {
        count,
        lastSeenAt: clampTimestamp(r.lastSeenAt, now),
        recentSourceIds
      };
    }
  }

  const flashcardStageByCard: Record<string, FlashcardMasteryStage> = {};
  if (
    parsed.flashcardStageByCard &&
    typeof parsed.flashcardStageByCard === 'object' &&
    !Array.isArray(parsed.flashcardStageByCard)
  ) {
    for (const [cid, rawStage] of Object.entries(
      parsed.flashcardStageByCard as Record<string, unknown>
    )) {
      if (!validCardIds.has(cid)) continue;
      if (
        rawStage === 1 ||
        rawStage === 2 ||
        rawStage === 3 ||
        rawStage === 4 ||
        rawStage === 5
      ) {
        flashcardStageByCard[cid] = rawStage;
      }
    }
  }

  const guidedTierByExercise: Record<string, GuidedProofTier> = {};
  if (
    parsed.guidedTierByExercise &&
    typeof parsed.guidedTierByExercise === 'object' &&
    !Array.isArray(parsed.guidedTierByExercise)
  ) {
    for (const [exId, rawTier] of Object.entries(
      parsed.guidedTierByExercise as Record<string, unknown>
    )) {
      if (
        exId === '__proto__' ||
        exId === 'constructor' ||
        exId === 'prototype' ||
        exId.length === 0 ||
        exId.length > 160 ||
        (detailsReady && !validExerciseIds.has(exId))
      ) {
        continue;
      }
      if (typeof rawTier === 'string' && VALID_GUIDED_TIERS.has(rawTier as GuidedProofTier)) {
        guidedTierByExercise[exId] = rawTier as GuidedProofTier;
      }
    }
  }

  const completedVisualChallenges = Array.isArray(parsed.completedVisualChallenges)
    ? Array.from(
        new Set(
          parsed.completedVisualChallenges.filter(
            (k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 80
          )
        )
      ).slice(0, MAX_VISUAL_CHALLENGES)
    : [];

  const semesterWeek =
    typeof parsed.semesterWeek === 'number' &&
    Number.isInteger(parsed.semesterWeek) &&
    parsed.semesterWeek >= 1 &&
    parsed.semesterWeek <= 14
      ? parsed.semesterWeek
      : null;

  const resetAt =
    typeof parsed.resetAt === 'number' &&
    Number.isFinite(parsed.resetAt) &&
    parsed.resetAt > 0 &&
    parsed.resetAt <= MAX_VALID_TIMESTAMP_MS
      ? Math.floor(parsed.resetAt)
      : undefined;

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
    missedCounterexampleKeys,
    sandboxMode,
    exerciseMastery,
    cardRecall,
    misconceptionLog,
    flashcardStageByCard,
    guidedTierByExercise,
    completedVisualChallenges,
    semesterWeek,
    xp,
    comboStreak,
    bestCombo,
    dailyActivity,
    examHistory,
    ...(updatedAt !== undefined ? { updatedAt } : {}),
    ...(resetAt !== undefined ? { resetAt } : {}),
    locale: loc
  };
}

export function loadCourseProgress(course: CourseData): PersistedProgress {
  const empty = createEmptyCourseProgress(course, false);
  try {
    const raw = localStorage.getItem(course.courseId);
    if (!raw) {
      // Seamlessly hydrate preserved progress if this course was previously synced by a newer build
      const preserved = loadUnknownCoursesProgress()[course.courseId];
      if (preserved) {
        return sanitizeCourseProgress(course, preserved);
      }
      return { ...empty, locale: course.defaultLocale };
    }
    return sanitizeCourseProgress(course, JSON.parse(raw));
  } catch (_err) {
    return { ...empty, locale: course.defaultLocale };
  }
}

export function saveCourseProgress(courseId: string, progress: PersistedProgress): boolean {
  try {
    localStorage.setItem(courseId, JSON.stringify(progress));
    return true;
  } catch (_err) {
    // Ignore storage quota / privacy mode errors gracefully and notify caller
    return false;
  }
}

export const LOCALE_UPDATED_AT_STORAGE_KEY = 'trivial_locale_updated_at_v1';

export function loadLocaleUpdatedAt(): number {
  try {
    const raw = localStorage.getItem(LOCALE_UPDATED_AT_STORAGE_KEY);
    if (!raw) return 0;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > MAX_VALID_TIMESTAMP_MS) return 0;
    return Math.floor(n);
  } catch {
    return 0;
  }
}

export function saveLocaleUpdatedAt(ts: number): void {
  if (!Number.isFinite(ts) || ts < 0 || ts > MAX_VALID_TIMESTAMP_MS) return;
  try {
    localStorage.setItem(LOCALE_UPDATED_AT_STORAGE_KEY, String(Math.floor(ts)));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function exportAllProgressJson(
  courses: CourseData[],
  progressByCourse: Record<string, CourseProgressState>,
  locale: Locale,
  localeUpdatedAt?: number,
  unknownCourses?: UnknownCoursesMap
): string {
  const cleanLocaleTs =
    typeof localeUpdatedAt === 'number' &&
    Number.isFinite(localeUpdatedAt) &&
    localeUpdatedAt > 0 &&
    localeUpdatedAt <= MAX_VALID_TIMESTAMP_MS
      ? Math.floor(localeUpdatedAt)
      : undefined;
  const knownIds = new Set(courses.map((c) => c.courseId));
  const preservedUnknown = sanitizeUnknownCoursesMap(unknownCourses, knownIds);
  const coursesPayload: Record<string, unknown> = Object.fromEntries(
    courses.map((c) => [c.courseId, progressByCourse[c.courseId] || createEmptyCourseProgress(c)])
  );
  for (const cid of Object.keys(preservedUnknown).sort()) {
    coursesPayload[cid] = preservedUnknown[cid];
  }
  const payload = {
    version: 4,
    exportedAt: new Date().toISOString(),
    locale,
    ...(cleanLocaleTs !== undefined ? { localeUpdatedAt: cleanLocaleTs } : {}),
    courses: coursesPayload
  };
  return JSON.stringify(payload, null, 2);
}

/** Pure parser for imported backup JSON (no hidden localStorage side effects). */
export function parseImportedProgressJson(
  rawJson: string,
  courses: CourseData[]
): {
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  locale?: Locale;
  localeUpdatedAt?: number;
} | null {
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
    if (
      parsed.version !== undefined &&
      (typeof parsed.version !== 'number' ||
        !Number.isInteger(parsed.version) ||
        parsed.version < 1 ||
        parsed.version > SUPPORTED_EXPORT_MAX_VERSION)
    ) {
      return null;
    }
    const knownIds = new Set(courses.map((c) => c.courseId));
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
    const unknownCourses = sanitizeUnknownCoursesMap(parsed.courses, knownIds);
    const locale: Locale | undefined =
      parsed.locale === 'de' ||
      parsed.locale === 'en' ||
      parsed.locale === 'fr' ||
      parsed.locale === 'it'
        ? parsed.locale
        : undefined;
    const localeUpdatedAt =
      typeof parsed.localeUpdatedAt === 'number' &&
      Number.isFinite(parsed.localeUpdatedAt) &&
      parsed.localeUpdatedAt > 0 &&
      parsed.localeUpdatedAt <= MAX_VALID_TIMESTAMP_MS
        ? Math.floor(parsed.localeUpdatedAt)
        : undefined;
    return {
      progressByCourse: out,
      ...(Object.keys(unknownCourses).length > 0 ? { unknownCourses } : {}),
      locale,
      ...(localeUpdatedAt !== undefined ? { localeUpdatedAt } : {})
    };
  } catch (_e) {
    return null;
  }
}
