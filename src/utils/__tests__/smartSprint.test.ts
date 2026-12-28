import { describe, expect, it } from 'vitest';
import type { MathCard } from '../../types';
import {
  computeNextFlashcardStage,
  resolveSmartSprintDrill
} from '../flashcards/smartSprint';

const formulaCard: MathCard = {
  id: 'c_conv',
  chapterRef: '3.2',
  category: 'axiom',
  isStarter: true,
  formulaLatex: '\\forall \\varepsilon > 0 \\; \\exists N \\in \\mathbb{N} \\; \\forall n \\ge N : |a_n - a| < \\varepsilon',
  operational: {
    proofOpener: { de: 'Sei eps > 0 beliebig.' }
  },
  text: { de: { title: 'Konvergenz', shortDesc: 'Grenzwert', intuition: 'Nahe dran' } }
};

const proseOnlyCard: MathCard = {
  id: 'c_prose',
  chapterRef: '1.1',
  category: 'axiom',
  isStarter: true,
  text: { de: { title: 'Prosa', shortDesc: 'Kurz', intuition: 'Intuition' } }
};

describe('Smart Sprint flashcard mastery ladder', () => {
  it('maps L1..L5 to Reverse -> Cloze -> Bug -> Operational -> Recall for rich cards', () => {
    expect(resolveSmartSprintDrill(formulaCard, 1).concreteMode).toBe('reverse');
    expect(resolveSmartSprintDrill(formulaCard, 2).concreteMode).toBe('cloze');
    expect(resolveSmartSprintDrill(formulaCard, 3).concreteMode).toBe('bug');
    expect(resolveSmartSprintDrill(formulaCard, 4).concreteMode).toBe('operational');
    expect(resolveSmartSprintDrill(formulaCard, 5).concreteMode).toBe('recall');
  });

  it('gracefully skips unsupported modes for prose-only and non-clozable formula cards', () => {
    expect(resolveSmartSprintDrill(proseOnlyCard, 1).concreteMode).toBe('recall');
    expect(resolveSmartSprintDrill(proseOnlyCard, 3).concreteMode).toBe('recall');

    const tinyFormulaCard: MathCard = {
      id: 'c_tiny',
      chapterRef: '1.1',
      category: 'axiom',
      isStarter: true,
      formulaLatex: 'x',
      text: { de: { title: 'Tiny', shortDesc: '', intuition: '' } }
    };
    expect(resolveSmartSprintDrill(tinyFormulaCard, 2).concreteMode).not.toBe('cloze');
  });

  it('advances on easy or 2nd good and regresses on again', () => {
    expect(computeNextFlashcardStage({ currentStage: 1, rating: 'good', prevStreak: 0 })).toBe(1);
    expect(computeNextFlashcardStage({ currentStage: 1, rating: 'good', prevStreak: 1 })).toBe(2);
    expect(computeNextFlashcardStage({ currentStage: 2, rating: 'easy', prevStreak: 0 })).toBe(3);
    expect(computeNextFlashcardStage({ currentStage: 5, rating: 'easy', prevStreak: 5 })).toBe(5);
    expect(computeNextFlashcardStage({ currentStage: 3, rating: 'again', prevStreak: 2 })).toBe(2);
    expect(computeNextFlashcardStage({ currentStage: 1, rating: 'again', prevStreak: 0 })).toBe(1);
  });
});
