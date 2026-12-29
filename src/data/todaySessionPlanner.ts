/**
 * Shared pure offline adaptive "Today's Session" planner & misconception summarizer.
 * Node.js 22 native TypeScript compatible (explicit `.ts` extensions, `import type`, zero browser APIs)
 * so the browser Study Coach UI and Node 22 MCP `get_today_session` share one single source of truth.
 */

import type {
  CourseData,
  CourseProgressState,
  Locale,
  MisconceptionRecord,
  MisconceptionTag
} from '../types.ts';
import {
  getStagesForSemesterWeek,
  getUnlockedStageIds,
  isCardRecallDue,
  isExerciseDue
} from './progressionRules.ts';
import { computePrerequisiteDiagnostics } from './prerequisiteDiagnostics.ts';

export interface MisconceptionSummaryItem {
  tag: MisconceptionTag;
  count: number;
  lastSeenAt: number;
  recentSourceIds: string[];
  repairTarget?: { kind: 'exercise'; id: string } | { kind: 'counterexample'; drillId: string };
}

export type SessionQueueItem =
  | {
      id: string;
      kind: 'flashcard';
      cardId: string;
      reason: 'due_srs';
    }
  | {
      id: string;
      kind: 'prereq_card';
      cardId: string;
      status: 'locked' | 'weak';
      reason: 'prereq_repair';
    }
  | {
      id: string;
      kind: 'counterexample';
      drillId: string;
      hypId: string;
      misconceptionTag: MisconceptionTag;
      reason: 'misconception_check';
    }
  | {
      id: string;
      kind: 'exercise';
      exerciseId: string;
      reason: 'due_review' | 'proof_practice' | 'misconception_check';
      misconceptionTag?: MisconceptionTag;
    };

export interface TodaySessionPlan {
  items: SessionQueueItem[];
  estimatedMinutes: number;
  semesterWeek: number | null;
  counts: {
    flashcards: number;
    prereqRepairs: number;
    misconceptionChecks: number;
    proofPractice: number;
  };
}

export function summarizeMisconceptions(
  course: CourseData,
  log: Partial<Record<MisconceptionTag, MisconceptionRecord>> | undefined,
  options?: { unlockedStageIds?: Set<string>; unlockedCardIds?: Set<string>; sandboxMode?: boolean }
): MisconceptionSummaryItem[] {
  if (!log) return [];
  const entries = Object.entries(log) as Array<[MisconceptionTag, MisconceptionRecord | undefined]>;
  const items: MisconceptionSummaryItem[] = [];
  const filterByUnlock = Boolean(options && !options.sandboxMode);

  for (const [tag, rec] of entries) {
    if (!rec || rec.count <= 0) continue;
    let repairTarget: MisconceptionSummaryItem['repairTarget'];
    const matchingDrill = (course.counterexampleDrills || []).find(
      (d) =>
        (!filterByUnlock || !options?.unlockedCardIds || options.unlockedCardIds.has(d.cardId)) &&
        d.hypotheses.some((h) => (h.misconceptionTag ?? 'missing_hypothesis') === tag)
    );
    const matchingEx = course.exercises.find(
      (ex) =>
        ex.misconceptionTag === tag &&
        (!filterByUnlock || !options?.unlockedStageIds || options.unlockedStageIds.has(ex.stageId))
    );
    if (matchingEx) {
      repairTarget = { kind: 'exercise', id: matchingEx.id };
    } else if (matchingDrill) {
      repairTarget = { kind: 'counterexample', drillId: matchingDrill.id };
    }
    items.push({
      tag,
      count: rec.count,
      lastSeenAt: rec.lastSeenAt,
      recentSourceIds: rec.recentSourceIds,
      repairTarget
    });
  }

  return items.sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt);
}

/**
 * Deterministically assembles a balanced ~15-minute mixed "Today's Session":
 *   1. Due SRS Smart Sprint flashcards (up to 2)
 *   2. Weak/locked prerequisite card blocking a failed exercise in an unlocked stage (up to 1)
 *   3. Misconception check (counterexample drill or tagged exercise, up to 1)
 *   4. Proof / due exercise practice (up to 2 by default, or up to `limit` remaining slots)
 */
export function buildTodaySessionQueue(params: {
  course: CourseData;
  progress: CourseProgressState;
  locale: Locale;
  semesterWeek?: number | null;
  now?: number;
  limit?: number;
}): TodaySessionPlan {
  const {
    course,
    progress,
    locale,
    semesterWeek = progress.semesterWeek ?? null,
    now = Date.now(),
    limit
  } = params;

  const safeLimit =
    typeof limit === 'number' && Number.isFinite(limit) && limit > 0
      ? Math.min(12, Math.floor(limit))
      : undefined;

  const unlockedSet = new Set(progress.unlockedIds);
  const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);
  const weekStageIds = new Set(getStagesForSemesterWeek(course, semesterWeek).map((s) => s.id));
  const eligibleStageIds = new Set(
    Array.from(unlockedStageIds).filter((id) => weekStageIds.has(id))
  );
  // Ensure Sandbox / early learners still get items even if week filter has no cleared stages yet
  const effectiveStageIds = eligibleStageIds.size > 0 ? eligibleStageIds : unlockedStageIds;

  const cardRecall = progress.cardRecall || {};
  const mastery = progress.exerciseMastery || {};
  const items: SessionQueueItem[] = [];
  const usedExerciseIds = new Set<string>();

  // 1. Due SRS Flashcards (up to 2) — genuinely overdue reviewed cards first, then never-reviewed cards
  const eligibleStageCardIds = new Set<string>();
  for (const st of course.chapterStages) {
    if (!effectiveStageIds.has(st.id)) continue;
    for (const cid of st.starterCardIds) eligibleStageCardIds.add(cid);
    for (const cid of st.theoremIds) eligibleStageCardIds.add(cid);
  }

  const dueCards = course.cards
    .filter((c) => {
      if (c.category === 'auxiliary' || c.category === 'catalyst') return false;
      if (!unlockedSet.has(c.id)) return false;
      if (semesterWeek && eligibleStageCardIds.size > 0 && !eligibleStageCardIds.has(c.id)) {
        return false;
      }
      return isCardRecallDue(cardRecall[c.id], now);
    })
    .sort((a, b) => {
      const ra = cardRecall[a.id];
      const rb = cardRecall[b.id];
      const aReviewed = Boolean(ra);
      const bReviewed = Boolean(rb);
      if (aReviewed !== bReviewed) return aReviewed ? -1 : 1;
      if (ra && rb) return ra.nextReviewAt - rb.nextReviewAt;
      return a.chapterRef.localeCompare(b.chapterRef, undefined, { numeric: true });
    })
    .slice(0, 2);

  const queuedCardIds = new Set<string>();
  for (const card of dueCards) {
    queuedCardIds.add(card.id);
    items.push({
      id: `fc:${card.id}`,
      kind: 'flashcard',
      cardId: card.id,
      reason: 'due_srs'
    });
  }

  // 2. Weak/locked prerequisite repair (up to 1, scoped to unlocked/eligible stages so
  //    locked future chapters never leak into Campaign Mode sessions)
  const failedExercises = course.exercises.filter((ex) => {
    if (!effectiveStageIds.has(ex.stageId)) return false;
    const rec = mastery[ex.id];
    return rec && (rec.level === 'attempted' || rec.confidence === 'again');
  });
  let prereqCount = 0;
  for (const ex of failedExercises) {
    if (prereqCount >= 1) break;
    const diags = computePrerequisiteDiagnostics({
      course,
      locale,
      unlockedSet,
      cardRecall,
      exerciseMastery: mastery,
      activeExercise: ex,
      maxResults: 6
    });
    const gap = diags.find(
      (d) => (d.status === 'locked' || d.status === 'weak') && !queuedCardIds.has(d.cardId)
    );
    if (gap) {
      queuedCardIds.add(gap.cardId);
      items.push({
        id: `pre:${gap.cardId}`,
        kind: 'prereq_card',
        cardId: gap.cardId,
        status: gap.status === 'locked' ? 'locked' : 'weak',
        reason: 'prereq_repair'
      });
      prereqCount += 1;
    }
  }

  // 3. Misconception check (up to 1, scoped to unlocked cards/chapters)
  const topMisconceptions = summarizeMisconceptions(course, progress.misconceptionLog);
  if (topMisconceptions.length > 0) {
    const solvedCe = new Set(progress.solvedCounterexampleKeys || []);
    for (const miscItem of topMisconceptions) {
      const tag = miscItem.tag;
      const unsolvedDrill = (course.counterexampleDrills || []).find(
        (d) =>
          (progress.sandboxMode || unlockedSet.has(d.cardId)) &&
          (!semesterWeek || eligibleStageCardIds.size === 0 || eligibleStageCardIds.has(d.cardId)) &&
          d.hypotheses.some(
            (h) =>
              (h.misconceptionTag ?? 'missing_hypothesis') === tag &&
              !solvedCe.has(`${d.id}:${h.id}`)
          )
      );
      if (unsolvedDrill) {
        const hyp = unsolvedDrill.hypotheses.find(
          (h) =>
            (h.misconceptionTag ?? 'missing_hypothesis') === tag &&
            !solvedCe.has(`${unsolvedDrill.id}:${h.id}`)
        );
        if (hyp) {
          items.push({
            id: `ce:${unsolvedDrill.id}:${hyp.id}`,
            kind: 'counterexample',
            drillId: unsolvedDrill.id,
            hypId: hyp.id,
            misconceptionTag: tag,
            reason: 'misconception_check'
          });
          break;
        }
      }
      const taggedEx = course.exercises.find((ex) => {
        if (!effectiveStageIds.has(ex.stageId) || ex.misconceptionTag !== tag) return false;
        const rec = mastery[ex.id];
        return !rec || rec.level !== 'mastered' || isExerciseDue(rec, now);
      });
      if (taggedEx) {
        items.push({
          id: `ex:${taggedEx.id}`,
          kind: 'exercise',
          exerciseId: taggedEx.id,
          reason: 'misconception_check',
          misconceptionTag: tag
        });
        usedExerciseIds.add(taggedEx.id);
        break;
      }
    }
  }

  // 4. Proof & due exercise practice (up to 2 by default, or fill remaining slots when limit > 6)
  const eligibleExercises = course.exercises.filter((ex) => {
    if (!effectiveStageIds.has(ex.stageId) || usedExerciseIds.has(ex.id)) return false;
    const rec = mastery[ex.id];
    return !rec || rec.level !== 'mastered' || isExerciseDue(rec, now);
  });
  const dueOrNewProofs = eligibleExercises.sort((a, b) => {
    const ra = mastery[a.id];
    const rb = mastery[b.id];
    const aDue = isExerciseDue(ra, now) ? 0 : 1;
    const bDue = isExerciseDue(rb, now) ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    const aProof = a.kind === 'guided_proof' || a.kind === 'self_check' ? 0 : 1;
    const bProof = b.kind === 'guided_proof' || b.kind === 'self_check' ? 0 : 1;
    if (aProof !== bProof) return aProof - bProof;
    const aNew = !ra || ra.level === 'not_started' ? 0 : 1;
    const bNew = !rb || rb.level === 'not_started' ? 0 : 1;
    return aNew - bNew;
  });

  const proofCap = safeLimit !== undefined && safeLimit > 6 ? Math.max(2, safeLimit - items.length) : 2;
  for (const ex of dueOrNewProofs.slice(0, proofCap)) {
    items.push({
      id: `ex:${ex.id}`,
      kind: 'exercise',
      exerciseId: ex.id,
      reason: isExerciseDue(mastery[ex.id], now) ? 'due_review' : 'proof_practice'
    });
  }

  const finalItems = safeLimit !== undefined ? items.slice(0, safeLimit) : items;
  let finalFlashcards = 0;
  let finalPrereqs = 0;
  let finalMisconceptions = 0;
  let finalProofs = 0;
  for (const it of finalItems) {
    if (it.kind === 'flashcard') finalFlashcards += 1;
    else if (it.kind === 'prereq_card') finalPrereqs += 1;
    else if (it.kind === 'counterexample' || it.reason === 'misconception_check') {
      finalMisconceptions += 1;
    } else {
      finalProofs += 1;
    }
  }

  const estimatedMinutes = Math.max(
    finalItems.length > 0 ? 3 : 0,
    finalFlashcards * 1.5 + finalPrereqs * 2 + finalMisconceptions * 2.5 + finalProofs * 4
  );

  return {
    items: finalItems,
    estimatedMinutes: Math.round(estimatedMinutes),
    semesterWeek,
    counts: {
      flashcards: finalFlashcards,
      prereqRepairs: finalPrereqs,
      misconceptionChecks: finalMisconceptions,
      proofPractice: finalProofs
    }
  };
}
