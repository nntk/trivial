import { describe, expect, it } from 'vitest';
import { evaluateEpsilonNState } from '../../components/visuals/epsilonNLogic';

describe('evaluateEpsilonNState', () => {
  it('verifies Challenge 1 exact threshold N = 18 on (2n+1)/(n+3) with eps = 0.25', () => {
    const failing = evaluateEpsilonNState({
      seqId: 'rational',
      eps: 0.25,
      nThresh: 17,
      cauchyMode: false
    });
    expect(failing.showFiniteTube).toBe(true);
    expect(failing.targetL).toBe(2);
    expect(failing.visibleTailInsideTube).toBe(false);

    const passing = evaluateEpsilonNState({
      seqId: 'rational',
      eps: 0.25,
      nThresh: 18,
      cauchyMode: false
    });
    expect(passing.visibleTailInsideTube).toBe(true);
    expect(passing.divergentInsideTube).toBe(false);
    expect(passing.points.filter((p) => p.n >= 18).every((p) => p.ok)).toBe(true);
  });

  it('distinguishes (-1)^n at eps = 1.2 (inside open tube, divergent warning) vs eps = 1.0 (Challenge 2 boundary)', () => {
    const wideTube = evaluateEpsilonNState({
      seqId: 'oscillating',
      eps: 1.2,
      nThresh: 4,
      cauchyMode: false
    });
    expect(wideTube.showFiniteTube).toBe(true);
    expect(wideTube.visibleTailInsideTube).toBe(true);
    expect(wideTube.divergentInsideTube).toBe(true);
    expect(wideTube.points.filter((p) => p.n >= 4).every((p) => p.ok)).toBe(true);

    const boundary = evaluateEpsilonNState({
      seqId: 'oscillating',
      eps: 1.0,
      nThresh: 4,
      cauchyMode: false
    });
    expect(boundary.visibleTailInsideTube).toBe(false);
    expect(boundary.divergentInsideTube).toBe(false);
    expect(boundary.points.filter((p) => p.n >= 4).every((p) => !p.ok)).toBe(true);
  });

  it('verifies Challenge 3 exact Cauchy threshold N = 10 on (-1)^n/n with eps = 0.2', () => {
    const failing = evaluateEpsilonNState({
      seqId: 'alternating',
      eps: 0.2,
      nThresh: 9,
      cauchyMode: true
    });
    expect(failing.showFiniteTube).toBe(false);
    expect(failing.visibleTailInsideTube).toBe(false);
    expect(failing.tailMaxSpread).toBeGreaterThanOrEqual(0.2);

    const passing = evaluateEpsilonNState({
      seqId: 'alternating',
      eps: 0.2,
      nThresh: 10,
      cauchyMode: true
    });
    expect(passing.visibleTailInsideTube).toBe(true);
    expect(passing.tailMaxSpread).toBeLessThan(0.2);
  });

  it('hides the finite-limit tube for the divergent harmonic series', () => {
    const state = evaluateEpsilonNState({
      seqId: 'harmonic',
      eps: 0.5,
      nThresh: 3,
      cauchyMode: false
    });
    expect(state.showFiniteTube).toBe(false);
    expect(state.seq.limit).toBeNull();
    expect(state.visibleTailInsideTube).toBe(false);
    expect(state.divergentInsideTube).toBe(false);
  });
});
