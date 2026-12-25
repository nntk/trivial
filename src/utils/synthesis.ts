import type {
  ChapterStage,
  CourseData,
  NearMissCounterexample,
  SynthesisRecipe
} from '../types';
import { canonicalPairKey, getCourseIndex } from './courseIndex';
import { computeEffectiveUnlockedIds, getHighestUnlockedStageIndex } from './progress';

export type SynthesisEvaluation =
  | { kind: 'self_combine' }
  | { kind: 'chapter_locked_recipe'; stage: ChapterStage }
  | {
      kind: 'new_discovery';
      cardId: string;
      recipe: SynthesisRecipe;
      nextUnlockedIds: string[];
      unlockedStage: ChapterStage | null;
      allStagesCleared: boolean;
    }
  | { kind: 'already_known'; cardId: string; recipe: SynthesisRecipe }
  | { kind: 'near_miss'; nearMiss: NearMissCounterexample }
  | { kind: 'no_reaction' };

/** Pure, deterministic evaluation of combining two cards in the Synthesis Atelier. */
export function evaluateSynthesisPair(params: {
  course: CourseData;
  idA: string;
  idB: string;
  unlockedIds: string[];
  sandboxMode: boolean;
  allChaptersCleared: boolean;
}): SynthesisEvaluation {
  const { course, idA, idB, unlockedIds, sandboxMode, allChaptersCleared } = params;
  const index = getCourseIndex(course);
  const unlockedSet = new Set(unlockedIds);
  const key = canonicalPairKey(idA, idB);

  const matchedRecipe = index.recipeByPair.get(key);

  if (idA === idB && !matchedRecipe) {
    return { kind: 'self_combine' };
  }

  if (matchedRecipe) {
    const outId = matchedRecipe.outputCardId;
    const outStageIdx = index.stageIndexByCardId[outId] ?? 0;
    const highestUnlockedStageIndex = getHighestUnlockedStageIndex(
      course,
      unlockedIds,
      sandboxMode
    );

    if (!sandboxMode && !unlockedSet.has(outId) && outStageIdx > highestUnlockedStageIndex) {
      return {
        kind: 'chapter_locked_recipe',
        stage: course.chapterStages[outStageIdx]
      };
    }

    if (!unlockedSet.has(outId)) {
      const nextUnlockedIds = computeEffectiveUnlockedIds(
        course,
        [...unlockedIds, outId],
        sandboxMode
      );
      const nextUnlockedSet = new Set(nextUnlockedIds);
      const nextHighest = getHighestUnlockedStageIndex(course, nextUnlockedIds, sandboxMode);
      const unlockedStage =
        !sandboxMode && nextHighest > highestUnlockedStageIndex
          ? course.chapterStages[nextHighest]
          : null;
      const nowAllCleared = course.chapterStages.every((stage) =>
        stage.theoremIds.every((tid) => nextUnlockedSet.has(tid))
      );
      return {
        kind: 'new_discovery',
        cardId: outId,
        recipe: matchedRecipe,
        nextUnlockedIds,
        unlockedStage,
        allStagesCleared: !allChaptersCleared && nowAllCleared
      };
    }

    return { kind: 'already_known', cardId: outId, recipe: matchedRecipe };
  }

  const matchedNearMiss = index.nearMissByPair.get(key);
  if (matchedNearMiss) {
    return { kind: 'near_miss', nearMiss: matchedNearMiss };
  }

  return { kind: 'no_reaction' };
}

/** Returns all currently craftable, undiscovered recipes respecting Campaign vs. Free mode. */
export function getCraftableUndiscoveredRecipes(params: {
  course: CourseData;
  unlockedSet: Set<string>;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
}): SynthesisRecipe[] {
  const { course, unlockedSet, sandboxMode, highestUnlockedStageIndex } = params;
  const index = getCourseIndex(course);
  return course.recipes.filter((r) => {
    if (unlockedSet.has(r.outputCardId)) return false;
    if (!unlockedSet.has(r.inputs[0]) || !unlockedSet.has(r.inputs[1])) return false;
    const outStageIdx = index.stageIndexByCardId[r.outputCardId] ?? 0;
    return sandboxMode || outStageIdx <= highestUnlockedStageIndex;
  });
}

export interface HintDecision {
  cardId: string;
  /** True when the currently occupied slot has no craftable undiscovered partner and should be cleared. */
  clearIncompatibleSlot: boolean;
}

/**
 * Picks the best single ingredient card ID to highlight as a non-spoiling hint,
 * signaling whether an incompatible slot card should be cleared first to avoid an immediate fizzle.
 */
export function pickHintDecision(params: {
  course: CourseData;
  unlockedSet: Set<string>;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
  activeStageIndex: number;
  slotA: string | null;
  slotB?: string | null;
}): HintDecision | null {
  const {
    course,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    slotA,
    slotB = null
  } = params;
  const index = getCourseIndex(course);
  const craftable = getCraftableUndiscoveredRecipes({
    course,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex
  });
  if (craftable.length === 0) return null;

  const activeStageRecipes = craftable.filter(
    (r) => (index.stageIndexByCardId[r.outputCardId] ?? 0) === activeStageIndex
  );
  const pool = !sandboxMode && activeStageRecipes.length > 0 ? activeStageRecipes : craftable;
  const activeSlot = slotA || slotB;
  const matchingSlot = activeSlot
    ? pool.find((r) => r.inputs[0] === activeSlot || r.inputs[1] === activeSlot) ||
      craftable.find((r) => r.inputs[0] === activeSlot || r.inputs[1] === activeSlot)
    : undefined;

  if (matchingSlot && activeSlot) {
    return {
      cardId: matchingSlot.inputs[0] === activeSlot ? matchingSlot.inputs[1] : matchingSlot.inputs[0],
      clearIncompatibleSlot: false
    };
  }

  return {
    cardId: pool[0].inputs[0],
    clearIncompatibleSlot: Boolean(activeSlot)
  };
}

/** Picks the best single ingredient card ID to highlight as a non-spoiling hint. */
export function pickHintIngredient(params: {
  course: CourseData;
  unlockedSet: Set<string>;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
  activeStageIndex: number;
  slotA: string | null;
  slotB?: string | null;
}): string | null {
  return pickHintDecision(params)?.cardId ?? null;
}

/**
 * Returns a directional hint when a pair fails to react and an Active Target recipe is set.
 * Avoids spoiling the missing card while telling the student whether one selected card belongs.
 */
export function computeDirectionalNearHint(params: {
  targetRecipe: SynthesisRecipe | null;
  idA: string;
  idB: string;
}): 'both_wrong' | 'one_matches_target' | null {
  const { targetRecipe, idA, idB } = params;
  if (!targetRecipe) return null;
  const set = new Set(targetRecipe.inputs);
  const aIn = set.has(idA);
  const bIn = set.has(idB);
  if (aIn && bIn) return null;
  if (aIn || bIn) return 'one_matches_target';
  return 'both_wrong';
}

export interface SocraticAtelierHintResult {
  tier: 1 | 2 | 3;
  highlightCardId: string | null;
  clearIncompatibleSlot: boolean;
}

/**
 * 3-tier target-aware hint escalation for the Atelier:
 * - Tier 1: conceptual strategy clue (no card highlighted)
 * - Tier 2: highlights one missing ingredient card for the active target
 * - Tier 3: highlights the partner card (or second missing input)
 */
export function pickSocraticAtelierHint(params: {
  targetRecipe: SynthesisRecipe;
  tier: 1 | 2 | 3;
  slotA: string | null;
  slotB: string | null;
}): SocraticAtelierHintResult {
  const { targetRecipe, tier, slotA, slotB } = params;
  const [in1, in2] = targetRecipe.inputs;
  const slotted = new Set([slotA, slotB].filter((x): x is string => Boolean(x)));
  const hasIncompatibleSlot =
    slotted.size > 0 && Array.from(slotted).some((id) => id !== in1 && id !== in2);

  if (tier === 1) {
    return {
      tier: 1,
      highlightCardId: null,
      clearIncompatibleSlot: false
    };
  }

  const missing = targetRecipe.inputs.filter((id) => !slotted.has(id));
  if (tier === 2) {
    return {
      tier: 2,
      highlightCardId: missing[0] ?? in1,
      clearIncompatibleSlot: hasIncompatibleSlot
    };
  }

  return {
    tier: 3,
    highlightCardId: missing[1] ?? missing[0] ?? in2,
    clearIncompatibleSlot: hasIncompatibleSlot
  };
}
