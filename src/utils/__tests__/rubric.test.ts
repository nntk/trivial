import { describe, expect, it } from 'vitest';
import type { ProofRubric } from '../../types';
import { clampOverrideRating, evaluateProofRubric, isRatingAllowed } from '../rubric';

const sampleRubric: ProofRubric = {
  maxPoints: 6,
  criteria: [
    { id: 'c1', points: 2, label: { de: 'Setup' }, misconceptionTag: 'quantifier_order' },
    { id: 'c2', points: 2, label: { de: 'Bound' }, misconceptionTag: 'algebraic_bound' },
    { id: 'c3', points: 2, label: { de: 'Conclusion' }, misconceptionTag: 'missing_hypothesis' }
  ],
  commonMistakes: [
    { id: 'm1', label: { de: 'Divided by zero' }, fatal: true, misconceptionTag: 'domain_or_char_edge_case' },
    { id: 'm2', label: { de: 'Minor notation slip' }, fatal: false, misconceptionTag: 'algebraic_bound' }
  ]
};

describe('evaluateProofRubric & downward-only override', () => {
  it('awards Easy only on 100% clean, unhinted, non-bypassed rubric', () => {
    const res = evaluateProofRubric({
      rubric: sampleRubric,
      checkedCriteriaIds: ['c1', 'c2', 'c3'],
      flaggedMistakeIds: [],
      effortBypassed: false,
      hintsUsed: 0
    });
    expect(res.pointsEarned).toBe(6);
    expect(res.computedRating).toBe('easy');
    expect(res.capReason).toBeNull();
    expect(res.missedMisconceptionTags).toEqual([]);
  });

  it('caps at Good when hints were used or effort gate was bypassed', () => {
    const bypassed = evaluateProofRubric({
      rubric: sampleRubric,
      checkedCriteriaIds: ['c1', 'c2', 'c3'],
      flaggedMistakeIds: [],
      effortBypassed: true,
      hintsUsed: 0
    });
    expect(bypassed.computedRating).toBe('good');
    expect(bypassed.capReason).toBe('effort_bypass');

    const hinted = evaluateProofRubric({
      rubric: sampleRubric,
      checkedCriteriaIds: ['c1', 'c2', 'c3'],
      flaggedMistakeIds: [],
      effortBypassed: false,
      hintsUsed: 1
    });
    expect(hinted.computedRating).toBe('good');
    expect(hinted.capReason).toBe('hints_used');
  });

  it('forces Again on fatal flaw or below 65% and collects unique misconception tags', () => {
    const fatal = evaluateProofRubric({
      rubric: sampleRubric,
      checkedCriteriaIds: ['c1', 'c2', 'c3'],
      flaggedMistakeIds: ['m1'],
      effortBypassed: false,
      hintsUsed: 0
    });
    expect(fatal.hasFatalFlaw).toBe(true);
    expect(fatal.computedRating).toBe('again');
    expect(fatal.capReason).toBe('fatal_flaw');
    expect(fatal.missedMisconceptionTags).toEqual(['domain_or_char_edge_case']);

    const low = evaluateProofRubric({
      rubric: sampleRubric,
      checkedCriteriaIds: ['c1'],
      flaggedMistakeIds: ['m2'],
      effortBypassed: false,
      hintsUsed: 0
    });
    expect(low.pointsEarned).toBe(2);
    expect(low.computedRating).toBe('again');
    expect(low.capReason).toBe('below_pass');
    expect(low.missedMisconceptionTags).toContain('algebraic_bound');
    expect(low.missedMisconceptionTags).toContain('missing_hypothesis');
  });

  it('enforces downward-only override strictly', () => {
    expect(clampOverrideRating('good', 'easy')).toBe('good');
    expect(clampOverrideRating('good', 'again')).toBe('again');
    expect(clampOverrideRating('again', 'easy')).toBe('again');
    expect(clampOverrideRating('easy', 'good')).toBe('good');

    expect(isRatingAllowed('good', 'easy')).toBe(false);
    expect(isRatingAllowed('good', 'good')).toBe(true);
    expect(isRatingAllowed('good', 'again')).toBe(true);
  });
});
