import type {
  MisconceptionTag,
  ProofRubric,
  SelfCheckConfidence
} from '../types';

const RATING_RANK: Record<SelfCheckConfidence, number> = {
  again: 0,
  good: 1,
  easy: 2
};

export interface RubricEvaluationResult {
  pointsEarned: number;
  maxPoints: number;
  pct: number;
  hasFatalFlaw: boolean;
  missedMisconceptionTags: MisconceptionTag[];
  computedRating: SelfCheckConfidence;
  /** Maximum allowed rating (used by downward-only override UI). */
  maxAllowedRating: SelfCheckConfidence;
  capReason: 'fatal_flaw' | 'below_pass' | 'effort_bypass' | 'hints_used' | null;
}

/**
 * Deterministically evaluates a structured proof rubric into Swiss exam points,
 * misconception tags, and a capped SM-2 self-check rating.
 */
export function evaluateProofRubric(params: {
  rubric: ProofRubric;
  checkedCriteriaIds: string[];
  flaggedMistakeIds: string[];
  effortBypassed?: boolean;
  hintsUsed?: number;
}): RubricEvaluationResult {
  const {
    rubric,
    checkedCriteriaIds,
    flaggedMistakeIds,
    effortBypassed = false,
    hintsUsed = 0
  } = params;

  const checkedSet = new Set(checkedCriteriaIds);
  const flaggedSet = new Set(flaggedMistakeIds);

  let pointsEarned = 0;
  const tagSet = new Set<MisconceptionTag>();

  for (const criterion of rubric.criteria) {
    if (checkedSet.has(criterion.id)) {
      pointsEarned += criterion.points;
    } else if (criterion.misconceptionTag) {
      tagSet.add(criterion.misconceptionTag);
    }
  }

  let hasFatalFlaw = false;
  for (const mistake of rubric.commonMistakes ?? []) {
    if (flaggedSet.has(mistake.id)) {
      tagSet.add(mistake.misconceptionTag);
      if (mistake.fatal) {
        hasFatalFlaw = true;
      }
    }
  }

  const maxPoints = Math.max(1, rubric.maxPoints);
  const pct = Math.min(1, Math.max(0, pointsEarned / maxPoints));

  let computedRating: SelfCheckConfidence;
  let capReason: RubricEvaluationResult['capReason'] = null;

  if (hasFatalFlaw) {
    computedRating = 'again';
    capReason = 'fatal_flaw';
  } else if (pct < 0.65) {
    computedRating = 'again';
    capReason = 'below_pass';
  } else if (effortBypassed) {
    computedRating = 'good';
    capReason = 'effort_bypass';
  } else if (hintsUsed > 0) {
    computedRating = 'good';
    capReason = 'hints_used';
  } else if (pct >= 1 - 1e-9) {
    computedRating = 'easy';
  } else {
    computedRating = 'good';
  }

  return {
    pointsEarned: Math.round(pointsEarned * 100) / 100,
    maxPoints,
    pct,
    hasFatalFlaw,
    missedMisconceptionTags: Array.from(tagSet),
    computedRating,
    maxAllowedRating: computedRating,
    capReason
  };
}

/**
 * Downward-only override: learners may always lower their rating (e.g. Easy -> Good -> Again),
 * but can never upgrade above the rubric / effort-gate cap.
 */
export function clampOverrideRating(
  maxAllowedRating: SelfCheckConfidence,
  requested: SelfCheckConfidence
): SelfCheckConfidence {
  return RATING_RANK[requested] <= RATING_RANK[maxAllowedRating]
    ? requested
    : maxAllowedRating;
}

export function isRatingAllowed(
  maxAllowedRating: SelfCheckConfidence,
  candidate: SelfCheckConfidence
): boolean {
  return RATING_RANK[candidate] <= RATING_RANK[maxAllowedRating];
}
