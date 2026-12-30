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
  MisconceptionRecord,
  MisconceptionTag
} from '../../types';
import { MASTERY_ORDER } from '../mastery';
import {
  computeEffectiveUnlockedIds,
  createEmptyCourseProgress,
  sanitizeUnknownCoursesMap,
  type UnknownCoursesMap
} from '../progress';

const GUIDED_TIER_RANK: Record<GuidedProofTier, number> = {
  scaffolded: 0,
  faded: 1,
  blank_page: 2
};

const MAX_RECENT_SOURCES = 8;
const MAX_VISUAL_CHALLENGES = 200;
const MAX_DAILY_DAYS = 365;
const MAX_EXAM_HISTORY = 30;

/**
 * Estimates the most recent activity timestamp for a course state, falling back to
 * embedded practice/review/exam timestamps when explicit `updatedAt` is absent (v1-v3 backups).
 */
export function getCourseEffectiveUpdatedAt(state: CourseProgressState | undefined): number {
  if (!state) return 0;
  let latest = typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt) ? state.updatedAt : 0;
  if (typeof state.resetAt === 'number' && Number.isFinite(state.resetAt) && state.resetAt > latest) {
    latest = state.resetAt;
  }
  for (const rec of Object.values(state.exerciseMastery || {})) {
    if (rec && rec.lastPracticedAt > latest) latest = rec.lastPracticedAt;
  }
  for (const rec of Object.values(state.cardRecall || {})) {
    if (rec && rec.lastReviewedAt > latest) latest = rec.lastReviewedAt;
  }
  for (const rec of Object.values(state.misconceptionLog || {})) {
    if (rec && rec.lastSeenAt > latest) latest = rec.lastSeenAt;
  }
  for (const h of state.examHistory || []) {
    if (h && h.timestamp > latest) latest = h.timestamp;
  }
  return latest;
}

function getLatestPracticeTimestamp(state: CourseProgressState): number {
  let latest = 0;
  for (const rec of Object.values(state.exerciseMastery || {})) {
    if (rec && rec.lastPracticedAt > latest) latest = rec.lastPracticedAt;
  }
  return latest;
}

function sumDailyXp(daily: Record<string, DailyActivityEntry>): number {
  let total = 0;
  for (const entry of Object.values(daily)) {
    if (entry && Number.isFinite(entry.xp)) total += Math.max(0, entry.xp);
  }
  return total;
}

function pickNewerExerciseRecord(
  a: ExerciseMasteryRecord,
  b: ExerciseMasteryRecord
): ExerciseMasteryRecord {
  if (a.lastPracticedAt !== b.lastPracticedAt) {
    return a.lastPracticedAt > b.lastPracticedAt ? a : b;
  }
  if (a.attempts !== b.attempts) return a.attempts > b.attempts ? a : b;
  const rankA = MASTERY_ORDER[a.level];
  const rankB = MASTERY_ORDER[b.level];
  if (rankA !== rankB) return rankA > rankB ? a : b;
  if (a.correctCount !== b.correctCount) return a.correctCount > b.correctCount ? a : b;
  if (a.streak !== b.streak) return a.streak > b.streak ? a : b;
  if (a.nextReviewAt !== b.nextReviewAt) return a.nextReviewAt > b.nextReviewAt ? a : b;
  if ((a.easeFactor ?? 2.5) !== (b.easeFactor ?? 2.5)) {
    return (a.easeFactor ?? 2.5) > (b.easeFactor ?? 2.5) ? a : b;
  }
  if (a.hintsUsed !== b.hintsUsed) return a.hintsUsed < b.hintsUsed ? a : b;
  return (a.confidence ?? '') >= (b.confidence ?? '') ? a : b;
}

function pickNewerCardRecall(
  a: CardRecallRecord,
  b: CardRecallRecord
): { winner: 'a' | 'b' | 'tie'; record: CardRecallRecord } {
  if (a.lastReviewedAt !== b.lastReviewedAt) {
    return a.lastReviewedAt > b.lastReviewedAt
      ? { winner: 'a', record: a }
      : { winner: 'b', record: b };
  }
  if (a.streak !== b.streak) {
    return a.streak > b.streak ? { winner: 'a', record: a } : { winner: 'b', record: b };
  }
  if (a.intervalDays !== b.intervalDays) {
    return a.intervalDays > b.intervalDays
      ? { winner: 'a', record: a }
      : { winner: 'b', record: b };
  }
  if (a.nextReviewAt !== b.nextReviewAt) {
    return a.nextReviewAt > b.nextReviewAt
      ? { winner: 'a', record: a }
      : { winner: 'b', record: b };
  }
  if ((a.easeFactor ?? 2.5) !== (b.easeFactor ?? 2.5)) {
    return (a.easeFactor ?? 2.5) > (b.easeFactor ?? 2.5)
      ? { winner: 'a', record: a }
      : { winner: 'b', record: b };
  }
  if (a.lastRating !== b.lastRating) {
    return a.lastRating > b.lastRating
      ? { winner: 'a', record: a }
      : { winner: 'b', record: b };
  }
  return { winner: 'tie', record: a };
}

/**
 * Deterministically merges two `CourseProgressState` snapshots from different devices
 * without silent overwrites, while respecting explicit `resetAt` tombstones.
 *
 * Properties: commutative, idempotent, and preserves all `sanitizeCourseProgress` invariants.
 */
export function mergeCourseProgress(
  course: CourseData,
  local: CourseProgressState,
  remote: CourseProgressState
): CourseProgressState {
  const localTs = getCourseEffectiveUpdatedAt(local);
  const remoteTs = getCourseEffectiveUpdatedAt(remote);
  const localReset = local.resetAt ?? 0;
  const remoteReset = remote.resetAt ?? 0;

  // Hard epoch boundary: a strictly newer explicit course reset supersedes pre-reset replicas
  // so trivial offline touches or slight clock skew on an un-reset device never resurrect old progress.
  if (localReset > remoteReset) {
    return {
      ...local,
      updatedAt: Math.max(localTs, localReset),
      resetAt: localReset
    };
  }
  if (remoteReset > localReset) {
    return {
      ...remote,
      updatedAt: Math.max(remoteTs, remoteReset),
      resetAt: remoteReset
    };
  }

  // Commutative Last-Write-Wins for scalar preference fields
  const sandboxMode =
    remoteTs === localTs
      ? Boolean(local.sandboxMode || remote.sandboxMode)
      : remoteTs > localTs
      ? remote.sandboxMode
      : local.sandboxMode;
  const semesterWeek =
    remoteTs === localTs
      ? local.semesterWeek !== null &&
        local.semesterWeek !== undefined &&
        remote.semesterWeek !== null &&
        remote.semesterWeek !== undefined
        ? Math.max(local.semesterWeek, remote.semesterWeek)
        : (local.semesterWeek ?? remote.semesterWeek ?? null)
      : remoteTs > localTs
      ? (remote.semesterWeek ?? null)
      : (local.semesterWeek ?? null);

  // Set unions
  const unlockedIds = computeEffectiveUnlockedIds(
    course,
    [...local.unlockedIds, ...remote.unlockedIds],
    sandboxMode
  );
  const defeatedBossIds = Array.from(
    new Set([...local.defeatedBossIds, ...remote.defeatedBossIds])
  ).sort();
  const solvedCounterexampleKeys = Array.from(
    new Set([
      ...(local.solvedCounterexampleKeys || []),
      ...(remote.solvedCounterexampleKeys || [])
    ])
  ).sort();
  const missedCounterexampleKeys = Array.from(
    new Set([
      ...(local.missedCounterexampleKeys || []),
      ...(remote.missedCounterexampleKeys || [])
    ])
  ).sort();
  const completedVisualChallenges = Array.from(
    new Set([
      ...(local.completedVisualChallenges || []),
      ...(remote.completedVisualChallenges || [])
    ])
  )
    .sort()
    .slice(0, MAX_VISUAL_CHALLENGES);

  // Per-exercise SM-2 mastery: latest attempt wins, preserving streak <= correctCount <= attempts
  const exerciseMastery: Record<string, ExerciseMasteryRecord> = {};
  const allExIds = new Set([
    ...Object.keys(local.exerciseMastery || {}),
    ...Object.keys(remote.exerciseMastery || {})
  ]);
  for (const exId of allExIds) {
    const a = local.exerciseMastery[exId];
    const b = remote.exerciseMastery[exId];
    if (a && b) exerciseMastery[exId] = pickNewerExerciseRecord(a, b);
    else if (a) exerciseMastery[exId] = a;
    else if (b) exerciseMastery[exId] = b;
  }

  const solvedExerciseIds = Array.from(
    new Set([
      ...Object.entries(exerciseMastery)
        .filter(
          ([, rec]) =>
            rec.level === 'familiar' || rec.level === 'proficient' || rec.level === 'mastered'
        )
        .map(([id]) => id)
    ])
  ).sort();

  // Per-card SM-2 recall + Smart Sprint stage
  const cardRecall: Record<string, CardRecallRecord> = {};
  const recallWinner = new Map<string, 'a' | 'b' | 'tie'>();
  const allCardRecallIds = new Set([
    ...Object.keys(local.cardRecall || {}),
    ...Object.keys(remote.cardRecall || {})
  ]);
  for (const cid of allCardRecallIds) {
    const a = local.cardRecall?.[cid];
    const b = remote.cardRecall?.[cid];
    if (a && b) {
      const picked = pickNewerCardRecall(a, b);
      cardRecall[cid] = picked.record;
      recallWinner.set(cid, picked.winner);
    } else if (a) {
      cardRecall[cid] = a;
      recallWinner.set(cid, 'a');
    } else if (b) {
      cardRecall[cid] = b;
      recallWinner.set(cid, 'b');
    }
  }

  const flashcardStageByCard: Record<string, FlashcardMasteryStage> = {};
  const allStageCards = new Set([
    ...Object.keys(local.flashcardStageByCard || {}),
    ...Object.keys(remote.flashcardStageByCard || {})
  ]);
  for (const cid of allStageCards) {
    const sa = local.flashcardStageByCard?.[cid];
    const sb = remote.flashcardStageByCard?.[cid];
    if (sa !== undefined && sb !== undefined) {
      const w = recallWinner.get(cid);
      if (w === 'a') flashcardStageByCard[cid] = sa;
      else if (w === 'b') flashcardStageByCard[cid] = sb;
      else flashcardStageByCard[cid] = Math.max(sa, sb) as FlashcardMasteryStage;
    } else if (sa !== undefined) {
      flashcardStageByCard[cid] = sa;
    } else if (sb !== undefined) {
      flashcardStageByCard[cid] = sb;
    }
  }

  // Faded Proof Ladder: monotonic highest achieved tier
  const guidedTierByExercise: Record<string, GuidedProofTier> = {};
  const allGuidedIds = new Set([
    ...Object.keys(local.guidedTierByExercise || {}),
    ...Object.keys(remote.guidedTierByExercise || {})
  ]);
  for (const exId of allGuidedIds) {
    const ta = local.guidedTierByExercise?.[exId];
    const tb = remote.guidedTierByExercise?.[exId];
    if (ta && tb) {
      guidedTierByExercise[exId] = GUIDED_TIER_RANK[ta] >= GUIDED_TIER_RANK[tb] ? ta : tb;
    } else if (ta) {
      guidedTierByExercise[exId] = ta;
    } else if (tb) {
      guidedTierByExercise[exId] = tb;
    }
  }

  // Misconception Ledger
  const misconceptionLog: Partial<Record<MisconceptionTag, MisconceptionRecord>> = {};
  const allMiscTags = new Set<MisconceptionTag>([
    ...(Object.keys(local.misconceptionLog || {}) as MisconceptionTag[]),
    ...(Object.keys(remote.misconceptionLog || {}) as MisconceptionTag[])
  ]);
  for (const tag of allMiscTags) {
    const a = local.misconceptionLog?.[tag];
    const b = remote.misconceptionLog?.[tag];
    if (a && b) {
      let newerFirst: string[];
      if (a.lastSeenAt > b.lastSeenAt) {
        newerFirst = [...a.recentSourceIds, ...b.recentSourceIds];
      } else if (b.lastSeenAt > a.lastSeenAt) {
        newerFirst = [...b.recentSourceIds, ...a.recentSourceIds];
      } else {
        newerFirst = Array.from(new Set([...a.recentSourceIds, ...b.recentSourceIds])).sort();
      }
      misconceptionLog[tag] = {
        count: Math.max(a.count, b.count),
        lastSeenAt: Math.max(a.lastSeenAt, b.lastSeenAt),
        recentSourceIds: Array.from(new Set(newerFirst)).slice(0, MAX_RECENT_SOURCES)
      };
    } else if (a) {
      misconceptionLog[tag] = a;
    } else if (b) {
      misconceptionLog[tag] = b;
    }
  }

  // Daily activity: per-day max, keep most recent 365 days
  const mergedDaysMap = new Map<string, DailyActivityEntry>();
  for (const [day, entry] of Object.entries(local.dailyActivity || {})) {
    mergedDaysMap.set(day, { xp: entry.xp, solved: entry.solved });
  }
  for (const [day, entry] of Object.entries(remote.dailyActivity || {})) {
    const prev = mergedDaysMap.get(day);
    if (prev) {
      mergedDaysMap.set(day, {
        xp: Math.max(prev.xp, entry.xp),
        solved: Math.max(prev.solved, entry.solved)
      });
    } else {
      mergedDaysMap.set(day, { xp: entry.xp, solved: entry.solved });
    }
  }
  const dailyActivity: Record<string, DailyActivityEntry> = {};
  const sortedDays = Array.from(mergedDaysMap.keys()).sort().slice(-MAX_DAILY_DAYS);
  for (const day of sortedDays) {
    dailyActivity[day] = mergedDaysMap.get(day)!;
  }

  // Exam history: deduplicate by timestamp + mode + total with commutative tie-breaking
  const examMap = new Map<string, ExamHistoryEntry>();
  const pickExamEntry = (prev: ExamHistoryEntry, next: ExamHistoryEntry): ExamHistoryEntry => {
    if (next.correct !== prev.correct) return next.correct > prev.correct ? next : prev;
    if ((next.pointsEarned ?? -1) !== (prev.pointsEarned ?? -1)) {
      return (next.pointsEarned ?? -1) > (prev.pointsEarned ?? -1) ? next : prev;
    }
    if ((next.swissGrade ?? -1) !== (prev.swissGrade ?? -1)) {
      return (next.swissGrade ?? -1) > (prev.swissGrade ?? -1) ? next : prev;
    }
    if (next.xpEarned !== prev.xpEarned) return next.xpEarned > prev.xpEarned ? next : prev;
    return JSON.stringify(canonicalizeUnknownValue(next, false)) >=
      JSON.stringify(canonicalizeUnknownValue(prev, false))
      ? next
      : prev;
  };
  for (const entry of [...(local.examHistory || []), ...(remote.examHistory || [])]) {
    const key = `${entry.timestamp}:${entry.mode}:${entry.total}`;
    const prev = examMap.get(key);
    examMap.set(key, prev ? pickExamEntry(prev, entry) : entry);
  }
  const examHistory = Array.from(examMap.values())
    .sort(
      (a, b) =>
        a.timestamp - b.timestamp ||
        a.mode.localeCompare(b.mode) ||
        a.total - b.total
    )
    .slice(-MAX_EXAM_HISTORY);

  // XP: preserve independent study days across devices without double-counting
  const baseLocal = Math.max(0, local.xp - sumDailyXp(local.dailyActivity || {}));
  const baseRemote = Math.max(0, remote.xp - sumDailyXp(remote.dailyActivity || {}));
  const xp = Math.max(local.xp, remote.xp, Math.max(baseLocal, baseRemote) + sumDailyXp(dailyActivity));

  const latestLocalPractice = getLatestPracticeTimestamp(local);
  const latestRemotePractice = getLatestPracticeTimestamp(remote);
  const comboStreak =
    latestLocalPractice === latestRemotePractice
      ? Math.max(local.comboStreak, remote.comboStreak)
      : latestLocalPractice > latestRemotePractice
      ? local.comboStreak
      : remote.comboStreak;
  const bestCombo = Math.max(local.bestCombo, remote.bestCombo, comboStreak);

  const mergedUpdatedAt = Math.max(localTs, remoteTs);
  const mergedResetAt = Math.max(localReset, remoteReset);

  return {
    unlockedIds,
    defeatedBossIds,
    solvedExerciseIds,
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
    ...(mergedUpdatedAt > 0 ? { updatedAt: mergedUpdatedAt } : {}),
    ...(mergedResetAt > 0 ? { resetAt: mergedResetAt } : {})
  };
}

function canonicalizeCourseForFingerprint(state: CourseProgressState) {
  const sortRecord = <T>(rec: Record<string, T> | undefined): Array<[string, unknown]> =>
    Object.entries(rec || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k, canonicalizeUnknownValue(v, false)]);

  return {
    u: [...state.unlockedIds].sort(),
    b: [...state.defeatedBossIds].sort(),
    s: [...state.solvedExerciseIds].sort(),
    ceS: [...(state.solvedCounterexampleKeys || [])].sort(),
    ceM: [...(state.missedCounterexampleKeys || [])].sort(),
    sb: state.sandboxMode,
    em: sortRecord(state.exerciseMastery),
    cr: sortRecord(state.cardRecall),
    ml: sortRecord(state.misconceptionLog as Record<string, MisconceptionRecord>),
    fs: sortRecord(state.flashcardStageByCard),
    gt: sortRecord(state.guidedTierByExercise),
    vc: [...(state.completedVisualChallenges || [])].sort(),
    sw: state.semesterWeek ?? null,
    xp: state.xp,
    cs: state.comboStreak,
    bc: state.bestCombo,
    da: sortRecord(state.dailyActivity),
    eh: (state.examHistory || []).map((e) => canonicalizeUnknownValue(e, false)),
    ra: state.resetAt ?? 0
  };
}

function extractRawCourseUpdatedAt(raw: Record<string, unknown>): number {
  let latest = 0;
  if (typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > latest) {
    latest = raw.updatedAt;
  }
  if (typeof raw.resetAt === 'number' && Number.isFinite(raw.resetAt) && raw.resetAt > latest) {
    latest = raw.resetAt;
  }
  return latest;
}

function canonicalizeUnknownValue(val: unknown, isRoot: boolean = false): unknown {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => canonicalizeUnknownValue(item, false));
  }
  const entries: Array<[string, unknown]> = [];
  for (const k of Object.keys(val as Record<string, unknown>).sort()) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (isRoot && k === 'updatedAt') continue;
    entries.push([k, canonicalizeUnknownValue((val as Record<string, unknown>)[k], false)]);
  }
  return entries;
}

function collectUnknownCourses(
  knownIds: ReadonlySet<string>,
  byCourse: Record<string, CourseProgressState>,
  explicitUnknown?: UnknownCoursesMap
): UnknownCoursesMap {
  const combined: Record<string, unknown> = {};
  for (const [cid, val] of Object.entries(byCourse || {})) {
    if (!knownIds.has(cid)) {
      combined[cid] = val;
    }
  }
  if (explicitUnknown) {
    for (const [cid, val] of Object.entries(explicitUnknown)) {
      if (!knownIds.has(cid)) {
        combined[cid] = val;
      }
    }
  }
  return sanitizeUnknownCoursesMap(combined, knownIds);
}

/**
 * Deterministic semantic fingerprint of progress + locale (ignores volatile `updatedAt` / `exportedAt`)
 * so identical states never trigger redundant GitHub commits.
 */
export function computeProgressFingerprint(
  courses: CourseData[],
  progressByCourse: Record<string, CourseProgressState>,
  locale: Locale,
  unknownCourses?: UnknownCoursesMap
): string {
  const knownIds = new Set(courses.map((c) => c.courseId));
  const preservedUnknown = collectUnknownCourses(knownIds, progressByCourse, unknownCourses);
  const unknownKeys = Object.keys(preservedUnknown).sort();
  const payload: Record<string, unknown> = {
    locale,
    courses: courses.map((c) => [
      c.courseId,
      canonicalizeCourseForFingerprint(
        progressByCourse[c.courseId] || createEmptyCourseProgress(c, false)
      )
    ])
  };
  if (unknownKeys.length > 0) {
    payload.unknownCourses = unknownKeys.map((cid) => [
      cid,
      canonicalizeUnknownValue(preservedUnknown[cid], true)
    ]);
  }
  const str = JSON.stringify(payload);
  // Fast deterministic 64-bit FNV-1a pair (two 32-bit lanes) — zero async crypto overhead
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}:${str.length}`;
}

export interface MergeAllProgressResult {
  mergedByCourse: Record<string, CourseProgressState>;
  mergedUnknownCourses: UnknownCoursesMap;
  mergedLocale: Locale;
  mergedLocaleUpdatedAt: number;
  changedLocally: boolean;
  needsPush: boolean;
  mergedFingerprint: string;
}

export function mergeAllProgress(params: {
  courses: CourseData[];
  localByCourse: Record<string, CourseProgressState>;
  localUnknownCourses?: UnknownCoursesMap;
  localLocale: Locale;
  localLocaleUpdatedAt?: number;
  remoteByCourse: Record<string, CourseProgressState>;
  remoteUnknownCourses?: UnknownCoursesMap;
  remoteLocale?: Locale;
  remoteLocaleUpdatedAt?: number;
  remoteExportedAt?: string;
}): MergeAllProgressResult {
  const {
    courses,
    localByCourse,
    localUnknownCourses,
    localLocale,
    localLocaleUpdatedAt = 0,
    remoteByCourse,
    remoteUnknownCourses,
    remoteLocale,
    remoteLocaleUpdatedAt = 0
  } = params;

  const knownIds = new Set(courses.map((c) => c.courseId));
  const mergedByCourse: Record<string, CourseProgressState> = {};
  let maxLocalCourseTs = 0;
  let maxRemoteCourseTs = 0;

  for (const c of courses) {
    const localState = localByCourse[c.courseId] || createEmptyCourseProgress(c, false);
    const remoteState = remoteByCourse[c.courseId];
    maxLocalCourseTs = Math.max(maxLocalCourseTs, getCourseEffectiveUpdatedAt(localState));
    if (remoteState) {
      maxRemoteCourseTs = Math.max(maxRemoteCourseTs, getCourseEffectiveUpdatedAt(remoteState));
      mergedByCourse[c.courseId] = mergeCourseProgress(c, localState, remoteState);
    } else {
      mergedByCourse[c.courseId] = localState;
    }
  }

  // Preserve unrecognized courseId entries (e.g. courses from newer/archived builds)
  // deterministically so older clients never silently drop them on push.
  const cleanLocalUnknown = collectUnknownCourses(knownIds, localByCourse, localUnknownCourses);
  const cleanRemoteUnknown = collectUnknownCourses(knownIds, remoteByCourse, remoteUnknownCourses);
  const mergedUnknownCourses: UnknownCoursesMap = {};
  const allUnknownIds = Array.from(
    new Set([...Object.keys(cleanLocalUnknown), ...Object.keys(cleanRemoteUnknown)])
  ).sort();
  for (const cid of allUnknownIds) {
    const a = cleanLocalUnknown[cid];
    const b = cleanRemoteUnknown[cid];
    if (a) maxLocalCourseTs = Math.max(maxLocalCourseTs, extractRawCourseUpdatedAt(a));
    if (b) maxRemoteCourseTs = Math.max(maxRemoteCourseTs, extractRawCourseUpdatedAt(b));
    if (a && b) {
      const tsA = extractRawCourseUpdatedAt(a);
      const tsB = extractRawCourseUpdatedAt(b);
      if (tsA !== tsB) {
        mergedUnknownCourses[cid] = tsB > tsA ? b : a;
      } else {
        const canonA = JSON.stringify(canonicalizeUnknownValue(a, true));
        const canonB = JSON.stringify(canonicalizeUnknownValue(b, true));
        mergedUnknownCourses[cid] = canonB >= canonA ? b : a;
      }
    } else if (a) {
      mergedUnknownCourses[cid] = a;
    } else if (b) {
      mergedUnknownCourses[cid] = b;
    }
  }

  const localLocTs =
    typeof localLocaleUpdatedAt === 'number' &&
    Number.isFinite(localLocaleUpdatedAt) &&
    localLocaleUpdatedAt > 0
      ? Math.floor(localLocaleUpdatedAt)
      : 0;
  const remoteLocTs =
    typeof remoteLocaleUpdatedAt === 'number' &&
    Number.isFinite(remoteLocaleUpdatedAt) &&
    remoteLocaleUpdatedAt > 0
      ? Math.floor(remoteLocaleUpdatedAt)
      : 0;

  let mergedLocale: Locale;
  let mergedLocaleUpdatedAt: number;
  if (!remoteLocale) {
    mergedLocale = localLocale;
    mergedLocaleUpdatedAt = localLocTs;
  } else if (localLocTs > 0 || remoteLocTs > 0) {
    if (remoteLocTs > localLocTs) {
      mergedLocale = remoteLocale;
      mergedLocaleUpdatedAt = remoteLocTs;
    } else if (localLocTs > remoteLocTs) {
      mergedLocale = localLocale;
      mergedLocaleUpdatedAt = localLocTs;
    } else {
      mergedLocale = remoteLocale.localeCompare(localLocale) >= 0 ? remoteLocale : localLocale;
      mergedLocaleUpdatedAt = localLocTs;
    }
  } else {
    // Legacy backups without explicit localeUpdatedAt: compare actual course activity timestamps
    // rather than push-time `remoteExportedAt` so local edits are not clobbered by upload time.
    mergedLocale =
      maxRemoteCourseTs > maxLocalCourseTs
        ? remoteLocale
        : maxLocalCourseTs > maxRemoteCourseTs
        ? localLocale
        : remoteLocale.localeCompare(localLocale) >= 0
        ? remoteLocale
        : localLocale;
    mergedLocaleUpdatedAt = 0;
  }

  const localFp = computeProgressFingerprint(courses, localByCourse, localLocale, cleanLocalUnknown);
  const remoteFp = computeProgressFingerprint(
    courses,
    remoteByCourse,
    remoteLocale || localLocale,
    cleanRemoteUnknown
  );
  const mergedFp = computeProgressFingerprint(
    courses,
    mergedByCourse,
    mergedLocale,
    mergedUnknownCourses
  );

  return {
    mergedByCourse,
    mergedUnknownCourses,
    mergedLocale,
    mergedLocaleUpdatedAt,
    changedLocally: mergedFp !== localFp,
    needsPush: mergedFp !== remoteFp,
    mergedFingerprint: mergedFp
  };
}
