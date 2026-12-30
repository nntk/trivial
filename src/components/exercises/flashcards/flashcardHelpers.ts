import type { MutationKind } from '../../../utils/flashcardDrills';
import type { UiTextMap } from '../../../i18n';

export type FlashcardStudyMode =
  | 'smart'
  | 'cloze'
  | 'bug'
  | 'operational'
  | 'reverse'
  | 'intuition'
  | 'recall';

export type OperationalPromptTab = 'opener' | 'negation' | 'boundary';

export function getMutationExplanation(kind: MutationKind | null, t: UiTextMap): string {
  switch (kind) {
    case 'quantifier_swap':
      return (
        t.flashcardBugExplainQuantSwap ||
        'Swapping the order of ∀ and ∃ fundamentally changes quantifier dependence (e.g., uniform vs. pointwise).'
      );
    case 'quantifier_flip':
      return (
        t.flashcardBugExplainQuantFlip ||
        'Flipping ∀ ↔ ∃ (or dropping uniqueness ∃!) changes whether a property holds for all objects or just one.'
      );
    case 'precondition_invert':
      return (
        t.flashcardBugExplainPrecond ||
        'Inverting or dropping a non-emptiness / non-zero precondition breaks the statement on degenerate cases.'
      );
    case 'connective_flip':
      return (
        t.flashcardBugExplainConnective ||
        'Changing ⇒ ↔ ⇔ or ∧ ↔ ∨ alters logical necessity/sufficiency or weakens a joint requirement.'
      );
    case 'relation_shift':
      return (
        t.flashcardBugExplainRelation ||
        'Shifting a relation (< ↔ ≤, ≠ ↔ =, ⊂ ↔ ∈) fails on boundary cases or mixes element/subset roles.'
      );
    default:
      return '';
  }
}
