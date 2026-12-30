import type { MisconceptionTag } from '../types';
import { getTodayKey } from './mastery';
import { getStagesForSemesterWeek } from '../data/progressionRules';
import {
  buildTodaySessionQueue,
  summarizeMisconceptions,
  type MisconceptionSummaryItem,
  type SessionQueueItem,
  type TodaySessionPlan
} from '../data/todaySessionPlanner';
import type { UiTextMap } from '../i18n';

export {
  buildTodaySessionQueue,
  getStagesForSemesterWeek,
  summarizeMisconceptions,
  type MisconceptionSummaryItem,
  type SessionQueueItem,
  type TodaySessionPlan
};

export function getMisconceptionLabel(tag: MisconceptionTag, t: UiTextMap): string {
  switch (tag) {
    case 'quantifier_order':
      return t.miscQuantifierOrder || 'Quantifier Order (∀ / ∃)';
    case 'missing_hypothesis':
      return t.miscMissingHypothesis || 'Missing Hypothesis';
    case 'domain_or_char_edge_case':
      return t.miscDomainEdge || 'Domain / char(K) Edge Case';
    case 'algebraic_bound':
      return t.miscAlgebraicBound || 'Algebraic / ε-N Bound';
    case 'converse_confusion':
      return t.miscConverse || 'Converse Confusion (⇒ vs. ⇐)';
    case 'logical_negation':
      return t.miscNegation || 'Logical Negation';
  }
}

export const TODAY_SESSION_STORAGE_KEY = 'trivial_today_session_done_v1';

interface StoredTodaySessionEntry {
  dayKey: string;
  completedIds: string[];
  snapshotItems?: SessionQueueItem[];
  semesterWeek?: number | null;
  sandboxMode?: boolean;
  unlockedStageKey?: string;
}

/** Computes a pure TodaySessionPlan summary from a list of queue items. */
export function summarizeTodaySessionItems(
  items: SessionQueueItem[],
  semesterWeek: number | null
): TodaySessionPlan {
  let flashcards = 0;
  let prereqRepairs = 0;
  let misconceptionChecks = 0;
  let proofPractice = 0;
  for (const it of items) {
    if (it.kind === 'flashcard') flashcards += 1;
    else if (it.kind === 'prereq_card') prereqRepairs += 1;
    else if (it.kind === 'counterexample' || it.reason === 'misconception_check') {
      misconceptionChecks += 1;
    } else {
      proofPractice += 1;
    }
  }
  const estimatedMinutes =
    items.length === 0
      ? 0
      : Math.round(
          Math.max(
            3,
            flashcards * 1.5 + prereqRepairs * 2 + misconceptionChecks * 2.5 + proofPractice * 4
          )
        );
  return {
    items,
    estimatedMinutes,
    semesterWeek,
    counts: { flashcards, prereqRepairs, misconceptionChecks, proofPractice }
  };
}

function readAllTodaySessionState(): Record<string, StoredTodaySessionEntry> {
  try {
    const raw = localStorage.getItem(TODAY_SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, StoredTodaySessionEntry>;
  } catch {
    return {};
  }
}

function writeAllTodaySessionState(all: Record<string, StoredTodaySessionEntry>): void {
  try {
    localStorage.setItem(TODAY_SESSION_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

/** Loads Today's Session completed item IDs for a course on the current local calendar day. */
export function loadTodaySessionCompleted(courseId: string, now: number = Date.now()): string[] {
  const todayKey = getTodayKey(now);
  const all = readAllTodaySessionState();
  const entry = all[courseId];
  if (!entry || entry.dayKey !== todayKey || !Array.isArray(entry.completedIds)) {
    return [];
  }
  return Array.from(
    new Set(entry.completedIds.filter((id): id is string => typeof id === 'string' && id.length > 0))
  ).slice(0, 64);
}

/** Persists Today's Session completed item IDs for a course on the current local calendar day. */
export function saveTodaySessionCompleted(
  courseId: string,
  completedIds: string[],
  now: number = Date.now()
): void {
  const todayKey = getTodayKey(now);
  const all = readAllTodaySessionState();
  const existing = all[courseId]?.dayKey === todayKey ? all[courseId] : undefined;
  const deduped = Array.from(new Set(completedIds.filter((id) => typeof id === 'string' && id.length > 0))).slice(0, 64);
  all[courseId] = {
    ...(existing || {}),
    dayKey: todayKey,
    completedIds: deduped
  };
  writeAllTodaySessionState(all);
}

/**
 * Loads the persisted daily snapshot of Today's Session queue items (preventing solved items
 * from disappearing and endlessly backfilling the queue mid-session).
 * Automatically invalidates when `semesterWeek`, `sandboxMode`, or `unlockedStageKey` changes.
 */
export function loadTodaySessionSnapshot(
  courseId: string,
  semesterWeek: number | null,
  sandboxMode: boolean,
  unlockedStageKey?: string,
  now: number = Date.now()
): SessionQueueItem[] | null {
  const todayKey = getTodayKey(now);
  const all = readAllTodaySessionState();
  const entry = all[courseId];
  if (
    !entry ||
    entry.dayKey !== todayKey ||
    !Array.isArray(entry.snapshotItems) ||
    entry.snapshotItems.length === 0
  ) {
    return null;
  }
  if ((entry.semesterWeek ?? null) !== semesterWeek || Boolean(entry.sandboxMode) !== sandboxMode) {
    return null;
  }
  if (unlockedStageKey !== undefined && entry.unlockedStageKey !== undefined && entry.unlockedStageKey !== unlockedStageKey) {
    return null;
  }
  return entry.snapshotItems;
}

/** Persists a daily snapshot of Today's Session queue items for `(courseId, todayKey)`. */
export function saveTodaySessionSnapshot(
  courseId: string,
  items: SessionQueueItem[],
  semesterWeek: number | null,
  sandboxMode: boolean,
  unlockedStageKey?: string,
  now: number = Date.now()
): void {
  const todayKey = getTodayKey(now);
  const all = readAllTodaySessionState();
  const existing = all[courseId]?.dayKey === todayKey ? all[courseId] : undefined;
  all[courseId] = {
    dayKey: todayKey,
    completedIds: existing?.completedIds || [],
    snapshotItems: items,
    semesterWeek,
    sandboxMode,
    ...(unlockedStageKey !== undefined ? { unlockedStageKey } : {})
  };
  writeAllTodaySessionState(all);
}

/** Clears today's saved snapshot (e.g. on course reset or explicit Refresh Plan). */
export function clearTodaySessionSnapshot(courseId: string, now: number = Date.now()): void {
  const todayKey = getTodayKey(now);
  const all = readAllTodaySessionState();
  const existing = all[courseId];
  if (!existing || existing.dayKey !== todayKey) return;
  all[courseId] = {
    dayKey: todayKey,
    completedIds: []
  };
  writeAllTodaySessionState(all);
}

/** Clears all persisted Today's Session snapshots across all courses (e.g. on backup import or cloud merge). */
export function clearAllTodaySessionSnapshots(): void {
  try {
    localStorage.removeItem(TODAY_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage quota / privacy errors
  }
}

/** Idempotently marks a Today's Session item ID done for today and returns the updated list. */
export function markTodaySessionItemDone(
  courseId: string,
  itemId: string,
  now: number = Date.now()
): string[] {
  const cur = loadTodaySessionCompleted(courseId, now);
  if (cur.includes(itemId)) return cur;
  const next = [...cur, itemId];
  saveTodaySessionCompleted(courseId, next, now);
  return next;
}
