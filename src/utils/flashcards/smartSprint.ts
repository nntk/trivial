import type {
  FlashcardMasteryStage,
  MathCard,
  MisconceptionTag,
  SelfCheckConfidence
} from '../../types';
import { buildClozeDrill, buildMutationDrill, deriveAutoFormalNegation } from '../flashcardDrills';
import type { FlashcardStudyMode } from '../../components/exercises/flashcards/flashcardHelpers';

export interface SmartSprintResolution {
  stage: FlashcardMasteryStage;
  concreteMode: Exclude<FlashcardStudyMode, 'smart'>;
  stageLabelKey: string;
}

const STAGE_TO_MODE: Record<FlashcardMasteryStage, Exclude<FlashcardStudyMode, 'smart'>> = {
  1: 'reverse',
  2: 'cloze',
  3: 'bug',
  4: 'operational',
  5: 'recall'
};

const STAGE_LABEL_KEY: Record<FlashcardMasteryStage, string> = {
  1: 'smartStage1',
  2: 'smartStage2',
  3: 'smartStage3',
  4: 'smartStage4',
  5: 'smartStage5'
};

function isModeSupportedForCard(
  card: MathCard,
  mode: Exclude<FlashcardStudyMode, 'smart'>
): boolean {
  switch (mode) {
    case 'reverse':
      return Boolean(card.formulaLatex);
    case 'cloze':
      return Boolean(card.formulaLatex && buildClozeDrill(card.id, card.formulaLatex, 0) !== null);
    case 'bug':
      return Boolean(card.formulaLatex && buildMutationDrill(card.id, card.formulaLatex, 0) !== null);
    case 'operational':
      return Boolean(card.operational || deriveAutoFormalNegation(card.formulaLatex));
    case 'intuition':
    case 'recall':
      return true;
  }
}

/**
 * Resolves the concrete drill mode for a card's current Smart Sprint mastery stage (L1 -> L5).
 * Gracefully skips unsupported stages (e.g. L3 Bug when a formula has no valid mutation).
 */
export function resolveSmartSprintDrill(
  card: MathCard,
  stage: FlashcardMasteryStage = 1
): SmartSprintResolution {
  const candidate = STAGE_TO_MODE[stage];
  if (isModeSupportedForCard(card, candidate)) {
    return {
      stage,
      concreteMode: candidate,
      stageLabelKey: STAGE_LABEL_KEY[stage]
    };
  }

  // Search forward first, then backward, falling back to recall
  for (let s = stage + 1; s <= 5; s++) {
    const m = STAGE_TO_MODE[s as FlashcardMasteryStage];
    if (isModeSupportedForCard(card, m)) {
      return {
        stage: s as FlashcardMasteryStage,
        concreteMode: m,
        stageLabelKey: STAGE_LABEL_KEY[s as FlashcardMasteryStage]
      };
    }
  }
  for (let s = stage - 1; s >= 1; s--) {
    const m = STAGE_TO_MODE[s as FlashcardMasteryStage];
    if (isModeSupportedForCard(card, m)) {
      return {
        stage: s as FlashcardMasteryStage,
        concreteMode: m,
        stageLabelKey: STAGE_LABEL_KEY[s as FlashcardMasteryStage]
      };
    }
  }
  return {
    stage: 5,
    concreteMode: 'recall',
    stageLabelKey: STAGE_LABEL_KEY[5]
  };
}

/**
 * Advances or regresses a card's Smart Sprint mastery stage (`1..5`):
 * - `easy` advances +1 immediately
 * - `good` advances +1 when card already has a positive streak (`prevStreak >= 1`)
 * - `again` drops max(1, stage - 1)
 */
export function computeNextFlashcardStage(params: {
  currentStage: FlashcardMasteryStage;
  rating: SelfCheckConfidence;
  prevStreak: number;
  card?: MathCard;
}): FlashcardMasteryStage {
  const { currentStage, rating, prevStreak, card } = params;
  if (rating === 'again') {
    if (card) {
      for (let s = currentStage - 1; s >= 1; s--) {
        if (isModeSupportedForCard(card, STAGE_TO_MODE[s as FlashcardMasteryStage])) {
          return s as FlashcardMasteryStage;
        }
      }
      return currentStage;
    }
    return Math.max(1, currentStage - 1) as FlashcardMasteryStage;
  }
  if (rating === 'easy' || (rating === 'good' && prevStreak >= 1)) {
    if (card) {
      for (let s = currentStage + 1; s <= 5; s++) {
        if (isModeSupportedForCard(card, STAGE_TO_MODE[s as FlashcardMasteryStage])) {
          return s as FlashcardMasteryStage;
        }
      }
      return currentStage;
    }
    return Math.min(5, currentStage + 1) as FlashcardMasteryStage;
  }
  return currentStage;
}

export function inferFlashcardMisconceptionTag(
  mode: Exclude<FlashcardStudyMode, 'smart'>
): MisconceptionTag {
  switch (mode) {
    case 'bug':
    case 'cloze':
      return 'quantifier_order';
    case 'operational':
      return 'logical_negation';
    default:
      return 'missing_hypothesis';
  }
}
