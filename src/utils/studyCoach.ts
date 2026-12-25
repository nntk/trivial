import type {
  ChapterStage,
  CourseData,
  CourseProgressState,
  Locale,
  MisconceptionRecord,
  MisconceptionTag
} from '../types';
import { getUnlockedStageIds, isCardRecallDue, isExerciseDue } from './mastery';
import { computePrerequisiteDiagnostics } from './ai/aiPrompts';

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

export function getMisconceptionLabel(tag: MisconceptionTag, t: Record<string, string>): string {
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

export function summarizeMisconceptions(
  course: CourseData,
  log: Partial<Record<MisconceptionTag, MisconceptionRecord>> | undefined
): MisconceptionSummaryItem[] {
  if (!log) return [];
  const entries = Object.entries(log) as Array<[MisconceptionTag, MisconceptionRecord | undefined]>;
  const items: MisconceptionSummaryItem[] = [];

  for (const [tag, rec] of entries) {
    if (!rec || rec.count <= 0) continue;
    let repairTarget: MisconceptionSummaryItem['repairTarget'];
    const matchingDrill = (course.counterexampleDrills || []).find((d) =>
      d.hypotheses.some((h) => (h.misconceptionTag ?? 'missing_hypothesis') === tag)
    );
    const matchingEx = course.exercises.find((ex) => ex.misconceptionTag === tag);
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
 *   2. Weak/locked prerequisite card blocking a failed exercise (up to 1)
 *   3. Misconception check (counterexample drill or tagged exercise, up to 1)
 *   4. Proof / due exercise practice (up to 2, prioritizing guided_proof & self_check)
 */
export function buildTodaySessionQueue(params: {
  course: CourseData;
  progress: CourseProgressState;
  locale: Locale;
  semesterWeek?: number | null;
  now?: number;
}): TodaySessionPlan {
  const {
    course,
    progress,
    locale,
    semesterWeek = progress.semesterWeek ?? null,
    now = Date.now()
  } = params;

  const unlockedSet = new Set(progress.unlockedIds);
  const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);
  const weekStageIds = new Set(getStagesForSemesterWeek(course, semesterWeek).map((s) => s.id));
  const eligibleStageIds = new Set(
    Array.from(unlockedStageIds).filter((id) => weekStageIds.has(id))
  );
  // Ensure Sandbox / early learners still get items even if week filter has no cleared stages yet
  const effectiveStageIds =
    eligibleStageIds.size > 0 ? eligibleStageIds : unlockedStageIds;

  const cardRecall = progress.cardRecall || {};
  const mastery = progress.exerciseMastery || {};
  const items: SessionQueueItem[] = [];
  const usedExerciseIds = new Set<string>();

  // 1. Due SRS Flashcards (up to 2)
  const dueCards = course.cards
    .filter((c) => {
      if (c.category === 'auxiliary' || c.category === 'catalyst') return false;
      if (!unlockedSet.has(c.id)) return false;
      return isCardRecallDue(cardRecall[c.id], now);
    })
    .sort((a, b) => (cardRecall[a.id]?.nextReviewAt ?? 0) - (cardRecall[b.id]?.nextReviewAt ?? 0))
    .slice(0, 2);

  for (const card of dueCards) {
    items.push({
      id: `fc:${card.id}`,
      kind: 'flashcard',
      cardId: card.id,
      reason: 'due_srs'
    });
  }

  // 2. Weak/locked prerequisite repair (up to 1)
  const failedExercises = course.exercises.filter((ex) => {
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
      maxResults: 4
    });
    const gap = diags.find((d) => d.status === 'locked' || d.status === 'weak');
    if (gap) {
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

  // 3. Misconception check (up to 1)
  const topMisconceptions = summarizeMisconceptions(course, progress.misconceptionLog);
  let misconceptionCount = 0;
  if (topMisconceptions.length > 0) {
    const topTag = topMisconceptions[0].tag;
    const solvedCe = new Set(progress.solvedCounterexampleKeys || []);
    const unsolvedDrill = (course.counterexampleDrills || []).find((d) =>
      d.hypotheses.some(
        (h) =>
          (h.misconceptionTag ?? 'missing_hypothesis') === topTag &&
          !solvedCe.has(`${d.id}:${h.id}`)
      )
    );
    if (unsolvedDrill) {
      const hyp = unsolvedDrill.hypotheses.find(
        (h) =>
          (h.misconceptionTag ?? 'missing_hypothesis') === topTag &&
          !solvedCe.has(`${unsolvedDrill.id}:${h.id}`)
      );
      if (hyp) {
        items.push({
          id: `ce:${unsolvedDrill.id}:${hyp.id}`,
          kind: 'counterexample',
          drillId: unsolvedDrill.id,
          hypId: hyp.id,
          misconceptionTag: topTag,
          reason: 'misconception_check'
        });
        misconceptionCount += 1;
      }
    }
    if (misconceptionCount === 0) {
      const taggedEx = course.exercises.find(
        (ex) => effectiveStageIds.has(ex.stageId) && ex.misconceptionTag === topTag
      );
      if (taggedEx) {
        items.push({
          id: `ex:${taggedEx.id}`,
          kind: 'exercise',
          exerciseId: taggedEx.id,
          reason: 'misconception_check',
          misconceptionTag: topTag
        });
        usedExerciseIds.add(taggedEx.id);
        misconceptionCount += 1;
      }
    }
  }

  // 4. Proof & due exercise practice (up to 2)
  const eligibleExercises = course.exercises.filter(
    (ex) => effectiveStageIds.has(ex.stageId) && !usedExerciseIds.has(ex.id)
  );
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

  let proofCount = 0;
  for (const ex of dueOrNewProofs.slice(0, 2)) {
    items.push({
      id: `ex:${ex.id}`,
      kind: 'exercise',
      exerciseId: ex.id,
      reason: isExerciseDue(mastery[ex.id], now) ? 'due_review' : 'proof_practice'
    });
    proofCount += 1;
  }

  const estimatedMinutes = Math.max(
    items.length > 0 ? 3 : 0,
    dueCards.length * 1.5 + prereqCount * 2 + misconceptionCount * 2.5 + proofCount * 4
  );

  return {
    items,
    estimatedMinutes: Math.round(estimatedMinutes),
    semesterWeek,
    counts: {
      flashcards: dueCards.length,
      prereqRepairs: prereqCount,
      misconceptionChecks: misconceptionCount,
      proofPractice: proofCount
    }
  };
}
