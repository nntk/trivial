/**
 * Shared pure curriculum progression & SRS due-check predicates.
 * Node.js 22 native TypeScript compatible (explicit `.ts` extensions, `import type`, zero browser APIs)
 * so Vite browser code and Node 22 MCP/CLI tools share one single source of truth.
 */

import type {
  CardRecallRecord,
  ChapterStage,
  CourseData,
  ExerciseMasteryRecord
} from '../types.ts';

/**
 * Returns the highest stage index accessible in the Atelier:
 * - In Free/Sandbox mode, all stages are accessible (`stages.length - 1`).
 * - In Chapter/Campaign mode, stage `idx + 1` unlocks as soon as every theorem in stage `idx` is unlocked.
 */
export function getHighestUnlockedStageIndex(
  course: CourseData,
  unlockedIds: Iterable<string>,
  sandboxMode: boolean
): number {
  const stages = course.chapterStages;
  if (stages.length === 0) return 0;
  if (sandboxMode) return stages.length - 1;
  const unlockedSet = unlockedIds instanceof Set ? unlockedIds : new Set(unlockedIds);
  let idx = 0;
  while (
    idx < stages.length - 1 &&
    stages[idx].theoremIds.every((tid) => unlockedSet.has(tid))
  ) {
    idx += 1;
  }
  return idx;
}

/**
 * Returns the set of stage IDs whose practice exercises are unlocked:
 * - In Free/Sandbox mode, every stage's exercises are unlocked.
 * - In Chapter/Campaign mode, a stage's exercises unlock once all theorems in that stage are discovered.
 */
export function getUnlockedStageIds(
  course: CourseData,
  unlockedSet: Set<string>,
  sandboxMode: boolean
): Set<string> {
  const set = new Set<string>();
  course.chapterStages.forEach((st) => {
    const cleared =
      st.theoremIds.length === 0 || st.theoremIds.every((tid) => unlockedSet.has(tid));
    if (sandboxMode || cleared) {
      set.add(st.id);
    }
  });
  return set;
}

/**
 * Filters course stages covered up to and including the given UZH semester week (`1..14`).
 * Falls back to all stages when `semesterWeek` is unset or matches nothing.
 */
export function getStagesForSemesterWeek(
  course: CourseData,
  semesterWeek: number | null | undefined
): ChapterStage[] {
  if (!semesterWeek) return course.chapterStages;
  const matched = course.chapterStages.filter((st) => {
    if (!st.semesterWeeks || st.semesterWeeks.length === 0) return true;
    return st.semesterWeeks.some((w) => w <= semesterWeek);
  });
  return matched.length > 0 ? matched : course.chapterStages;
}

/**
 * Canonical spaced-repetition due check for practice exercises:
 * - `not_started` is never due
 * - `attempted` (failed/unresolved) is immediately due
 * - otherwise due once `now >= record.nextReviewAt`
 */
export function isExerciseDue(
  record: ExerciseMasteryRecord | undefined,
  now: number = Date.now()
): boolean {
  if (!record || record.level === 'not_started') return false;
  if (record.level === 'attempted') return true;
  return now >= record.nextReviewAt;
}

/**
 * Canonical spaced-repetition due check for definition/theorem flashcards:
 * unreviewed cards are immediately eligible; reviewed cards are due once `now >= record.nextReviewAt`.
 */
export function isCardRecallDue(
  record: CardRecallRecord | undefined,
  now: number = Date.now()
): boolean {
  if (!record) return true;
  return now >= record.nextReviewAt;
}
