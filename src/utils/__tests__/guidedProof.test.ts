import { describe, expect, it } from 'vitest';
import type {
  GuidedChoiceStep,
  GuidedFillTemplateStep,
  GuidedSelectBlocksStep
} from '../../types';
import {
  computeGuidedProofOutcome,
  computeRecommendedGuidedTier,
  evaluateChoiceStep,
  evaluateFillTemplate,
  evaluateSelectBlocks,
  normalizeMathExpression,
  splitTemplateSegments
} from '../guidedProof';

describe('guided proof pure evaluator engine', () => {
  it('normalizes equivalent math expressions cleanly', () => {
    expect(normalizeMathExpression('$\\varepsilon / 2$')).toBe('eps/2');
    expect(normalizeMathExpression('\\epsilon/2')).toBe('eps/2');
    expect(normalizeMathExpression('ε / 2')).toBe('eps/2');
    expect(normalizeMathExpression('\\max(N_1, N_2)')).toBe('max(n_1,n_2)');
    expect(normalizeMathExpression('\\frac{\\varepsilon}{2}')).toBe('eps/2');
    expect(normalizeMathExpression('\\frac{\\varepsilon}{2}')).toBe(
      normalizeMathExpression('\\varepsilon / 2')
    );
    expect(normalizeMathExpression('a \\leq b')).toBe('a<=b');
    // Preserves arrows, dots, function calls, products, and handles spaced \frac + powers
    expect(normalizeMathExpression('a \\leftarrow b')).toBe('a\\leftarrowb');
    expect(normalizeMathExpression('x_1 + \\cdots + x_n')).toBe('x_1+\\cdots+x_n');
    expect(normalizeMathExpression('f(x)')).toBe('f(x)');
    expect(normalizeMathExpression('2(3)')).toBe('2(3)');
    expect(normalizeMathExpression('\\frac {\\varepsilon} {2}')).toBe('eps/2');
    expect(normalizeMathExpression('\\frac{1}{k^2}')).toBe('1/k^2');
    expect(normalizeMathExpression('\\dfrac{1}{k^{2}}')).toBe('1/k^2');
    expect(normalizeMathExpression('\\tfrac{\\varepsilon}{2}')).toBe('eps/2');
    expect(normalizeMathExpression('+1')).toBe('1');
    expect(normalizeMathExpression('(-3)')).toBe('-3');
    expect(normalizeMathExpression('k^{-2}')).toBe('k^-2');
    expect(normalizeMathExpression('\\frac{-1}{2}')).toBe('-1/2');
    expect(normalizeMathExpression('\\frac{1}{-2}')).toBe('-1/2');
    expect(normalizeMathExpression('1/(-2)')).toBe('-1/2');
  });

  it('enforces blank numericRange even when linearRelation is satisfied', () => {
    const boundedLinear: GuidedFillTemplateStep = {
      id: 's_lin_range',
      role: 'adapt_step',
      mechanic: 'fill_template',
      prompt: { de: 'Pick positive x + y = 1' },
      canonicalProofLine: { de: 'x = 0.5, y = 0.5' },
      template: { de: 'x = {{b1}}, y = {{b2}}' },
      inputMode: 'freeform',
      linearRelation: { coeffs: { b1: 1, b2: 1 }, rhs: 1 },
      blanks: [
        { id: 'b1', acceptedExpressions: ['0.5'], numericRange: { min: 0, max: 1, minExclusive: true } },
        { id: 'b2', acceptedExpressions: ['0.5'], numericRange: { min: 0, max: 1, minExclusive: true } }
      ]
    };
    expect(evaluateFillTemplate(boundedLinear, { b1: '0.25', b2: '0.75' }).passed).toBe(true);
    expect(evaluateFillTemplate(boundedLinear, { b1: '-1', b2: '2' }).passed).toBe(false);
  });

  it('supports numericRange and coupled linearRelation freeform validation', () => {
    const rangeStep: GuidedFillTemplateStep = {
      id: 's_range',
      role: 'adapt_step',
      mechanic: 'fill_template',
      prompt: { de: 'Pick eps in (0, 1]' },
      canonicalProofLine: { de: 'eps = 1' },
      template: { de: 'eps = {{b1}}' },
      inputMode: 'freeform',
      blanks: [
        {
          id: 'b1',
          acceptedExpressions: ['1'],
          numericRange: { min: 0, max: 1, minExclusive: true }
        }
      ]
    };
    expect(evaluateFillTemplate(rangeStep, { b1: '1/5' }).passed).toBe(true);
    expect(evaluateFillTemplate(rangeStep, { b1: '0.01' }).passed).toBe(true);
    expect(evaluateFillTemplate(rangeStep, { b1: '0' }).passed).toBe(false);
    expect(evaluateFillTemplate(rangeStep, { b1: '2' }).passed).toBe(false);

    const bezoutStep: GuidedFillTemplateStep = {
      id: 's_bezout',
      role: 'adapt_step',
      mechanic: 'fill_template',
      prompt: { de: 'Solve 2x + 3y = 1' },
      canonicalProofLine: { de: '2(-1) + 3(1) = 1' },
      template: { de: 'x = {{b1}}, y = {{b2}}' },
      inputMode: 'freeform',
      linearRelation: { coeffs: { b1: 2, b2: 3 }, rhs: 1, integerOnly: true },
      blanks: [
        { id: 'b1', acceptedExpressions: ['-1'] },
        { id: 'b2', acceptedExpressions: ['1'] }
      ]
    };
    expect(evaluateFillTemplate(bezoutStep, { b1: '-1', b2: '1' }).passed).toBe(true);
    expect(evaluateFillTemplate(bezoutStep, { b1: '2', b2: '-1' }).passed).toBe(true);
    expect(evaluateFillTemplate(bezoutStep, { b1: '-4', b2: '+3' }).passed).toBe(true);
    expect(evaluateFillTemplate(bezoutStep, { b1: '0.5', b2: '0' }).passed).toBe(false);
    expect(evaluateFillTemplate(bezoutStep, { b1: '-1', b2: '2' }).passed).toBe(false);
  });

  it('evaluates select_blocks order-independently and reports missing/extra cards', () => {
    const step: GuidedSelectBlocksStep = {
      id: 's1',
      role: 'select_block',
      mechanic: 'select_blocks',
      prompt: { de: 'Pick blocks' },
      canonicalProofLine: { de: 'Use A and B.' },
      poolCardIds: ['a', 'b', 'c', 'd'],
      requiredCardIds: ['a', 'b']
    };
    expect(evaluateSelectBlocks(step, ['b', 'a']).passed).toBe(true);
    const partial = evaluateSelectBlocks(step, ['a', 'c']);
    expect(partial.passed).toBe(false);
    expect(partial.missingIds).toEqual(['b']);
    expect(partial.extraIds).toEqual(['c']);
  });

  it('evaluates fill_template in both token-bank and freeform modes', () => {
    const tokenStep: GuidedFillTemplateStep = {
      id: 's2',
      role: 'adapt_step',
      mechanic: 'fill_template',
      prompt: { de: 'Adapt' },
      canonicalProofLine: { de: 'Done' },
      template: { de: 'Set $\\varepsilon\' = {{b1}}$ and $N = {{b2}}$.' },
      inputMode: 'tokens',
      blanks: [
        { id: 'b1', acceptedTokenIds: ['t_half'] },
        { id: 'b2', acceptedTokenIds: ['t_max'] }
      ],
      tokens: [
        { id: 't_half', label: { de: '$\\varepsilon/2$' } },
        { id: 't_max', label: { de: '$\\max(N_1, N_2)$' } },
        { id: 't_min', label: { de: '$\\min(N_1, N_2)$' } }
      ]
    };

    expect(evaluateFillTemplate(tokenStep, { b1: 't_half', b2: 't_max' }).passed).toBe(true);
    const wrong = evaluateFillTemplate(tokenStep, { b1: 't_half', b2: 't_min' });
    expect(wrong.passed).toBe(false);
    expect(wrong.firstWrongBlankId).toBe('b2');
    expect(wrong.blankResults).toEqual({ b1: true, b2: false });

    const freeformStep: GuidedFillTemplateStep = {
      ...tokenStep,
      id: 's2_free',
      inputMode: 'freeform',
      blanks: [
        { id: 'b1', acceptedExpressions: ['\\varepsilon/2', 'eps/2'] },
        { id: 'b2', acceptedExpressions: ['\\max(N_1, N_2)'] }
      ]
    };
    expect(
      evaluateFillTemplate(freeformStep, { b1: ' $\\epsilon / 2$ ', b2: 'max(N_1, N_2)' }).passed
    ).toBe(true);
  });

  it('splits template placeholders into text and blank segments', () => {
    const segs = splitTemplateSegments('Choose {{b1}} and {{b2}}!');
    expect(segs).toEqual([
      { kind: 'text', text: 'Choose ' },
      { kind: 'blank', blankId: 'b1' },
      { kind: 'text', text: ' and ' },
      { kind: 'blank', blankId: 'b2' },
      { kind: 'text', text: '!' }
    ]);
  });

  it('evaluates choice step and computes overall mastery outcome', () => {
    const choice: GuidedChoiceStep = {
      id: 's3',
      role: 'conclude',
      mechanic: 'choice',
      prompt: { de: 'Conclude' },
      canonicalProofLine: { de: 'QED' },
      options: [
        { id: 'o1', text: { de: 'Right' } },
        { id: 'o2', text: { de: 'Wrong' }, feedback: { de: 'Why wrong' } }
      ],
      correctOptionId: 'o1'
    };
    expect(evaluateChoiceStep(choice, 'o1').passed).toBe(true);
    expect(evaluateChoiceStep(choice, 'o2').passed).toBe(false);

    expect(computeGuidedProofOutcome({ totalSteps: 4, mistakes: 0, hintsUsed: 0 })).toEqual({
      correct: true,
      effectiveHintsUsed: 0
    });
    expect(computeGuidedProofOutcome({ totalSteps: 4, mistakes: 2, hintsUsed: 1 })).toEqual({
      correct: true,
      effectiveHintsUsed: 3
    });
    expect(
      computeGuidedProofOutcome({ totalSteps: 4, mistakes: 0, hintsUsed: 0, selfRatedAgainCount: 1 })
    ).toEqual({
      correct: false,
      effectiveHintsUsed: 1
    });
  });

  it('escalates the Faded Proof Ladder only on clean solves', () => {
    expect(
      computeRecommendedGuidedTier({ currentTier: 'scaffolded', correct: true, effectiveHintsUsed: 0 })
    ).toBe('faded');
    expect(
      computeRecommendedGuidedTier({ currentTier: 'scaffolded', correct: true, effectiveHintsUsed: 1 })
    ).toBe('scaffolded');
    expect(
      computeRecommendedGuidedTier({ currentTier: 'faded', correct: true, effectiveHintsUsed: 0 })
    ).toBe('blank_page');
    expect(
      computeRecommendedGuidedTier({ currentTier: 'blank_page', correct: true, effectiveHintsUsed: 0 })
    ).toBe('blank_page');
  });
});
