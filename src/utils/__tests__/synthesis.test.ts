import { describe, expect, it } from 'vitest';
import type { CourseData } from '../../types';
import { computeNodeLineage, getCourseIndex } from '../courseIndex';
import {
  computeDirectionalNearHint,
  evaluateSynthesisPair,
  pickHintDecision,
  pickHintIngredient,
  pickSocraticAtelierHint
} from '../synthesis';

const miniCourse: CourseData = {
  courseId: 'test_course',
  defaultLocale: 'en',
  shortLabel: { de: 'Test', en: 'Test' },
  title: { de: 'Test', en: 'Test' },
  subtitle: { de: 'Sub', en: 'Sub' },
  chapters: [
    { key: 'Ch. 1', label: { de: 'Ch 1', en: 'Ch 1' } },
    { key: 'Ch. 2', label: { de: 'Ch 2', en: 'Ch 2' } }
  ],
  chapterStages: [
    {
      id: 's1',
      key: 'Ch. 1',
      chapterPrefixes: ['1.'],
      shortTitle: { de: 'Ch 1', en: 'Ch 1' },
      label: { de: 'Ch 1', en: 'Ch 1' },
      starterCardIds: ['ax1', 'cat1'],
      theoremIds: ['thm1']
    },
    {
      id: 's2',
      key: 'Ch. 2',
      chapterPrefixes: ['2.'],
      shortTitle: { de: 'Ch 2', en: 'Ch 2' },
      label: { de: 'Ch 2', en: 'Ch 2' },
      starterCardIds: ['ax2'],
      theoremIds: ['thm2']
    }
  ],
  cards: [
    { id: 'ax1', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'A1', shortDesc: '', intuition: '' } } },
    { id: 'cat1', chapterRef: '1.2', category: 'catalyst', isStarter: true, text: { de: { title: 'C1', shortDesc: '', intuition: '' } } },
    { id: 'thm1', chapterRef: '1.3', category: 'theorem', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } },
    { id: 'ax2', chapterRef: '2.1', category: 'axiom', isStarter: true, text: { de: { title: 'A2', shortDesc: '', intuition: '' } } },
    { id: 'thm2', chapterRef: '2.2', category: 'theorem', isStarter: false, text: { de: { title: 'T2', shortDesc: '', intuition: '' } } }
  ],
  recipes: [
    { id: 'r1', inputs: ['ax1', 'cat1'], outputCardId: 'thm1', reactionExplanation: { de: 'ok' } },
    { id: 'r2', inputs: ['thm1', 'ax2'], outputCardId: 'thm2', reactionExplanation: { de: 'ok2' } }
  ],
  nearMisses: [
    { inputs: ['ax1', 'ax2'], explanation: { de: 'near miss' } }
  ],
  bosses: [],
  exercises: []
};

describe('synthesis engine & DAG lineage', () => {
  it('matches recipes order-independently and unlocks next chapter stage', () => {
    const res = evaluateSynthesisPair({
      course: miniCourse,
      idA: 'cat1',
      idB: 'ax1',
      unlockedIds: ['ax1', 'cat1'],
      sandboxMode: false,
      allChaptersCleared: false
    });
    expect(res.kind).toBe('new_discovery');
    if (res.kind === 'new_discovery') {
      expect(res.cardId).toBe('thm1');
      expect(res.unlockedStage?.id).toBe('s2');
      expect(res.nextUnlockedIds).toContain('ax2');
    }
  });

  it('detects self-combine and near-miss counterexamples', () => {
    const selfRes = evaluateSynthesisPair({
      course: miniCourse,
      idA: 'ax1',
      idB: 'ax1',
      unlockedIds: ['ax1', 'cat1'],
      sandboxMode: false,
      allChaptersCleared: false
    });
    expect(selfRes.kind).toBe('self_combine');

    const nmRes = evaluateSynthesisPair({
      course: miniCourse,
      idA: 'ax2',
      idB: 'ax1',
      unlockedIds: ['ax1', 'cat1', 'ax2'],
      sandboxMode: true,
      allChaptersCleared: false
    });
    expect(nmRes.kind).toBe('near_miss');
  });

  it('picks partner ingredient when slotA is filled and traces full DAG lineage', () => {
    const hint = pickHintIngredient({
      course: miniCourse,
      unlockedSet: new Set(['ax1', 'cat1']),
      sandboxMode: false,
      highestUnlockedStageIndex: 0,
      activeStageIndex: 0,
      slotA: 'ax1'
    });
    expect(hint).toBe('cat1');

    const idx = getCourseIndex(miniCourse);
    expect(idx.totalCollectible).toBe(5);
    const lineage = computeNodeLineage('thm1', [
      { from: 'ax1', to: 'thm1' },
      { from: 'cat1', to: 'thm1' },
      { from: 'thm1', to: 'thm2' },
      { from: 'ax2', to: 'thm2' }
    ]);
    expect(lineage.ancestors.has('ax1')).toBe(true);
    expect(lineage.ancestors.has('cat1')).toBe(true);
    expect(lineage.descendants.has('thm2')).toBe(true);

    // Incompatible occupied slot signals clearIncompatibleSlot so clicking hint won't fizzle
    const incompat = pickHintDecision({
      course: miniCourse,
      unlockedSet: new Set(['ax1', 'cat1', 'ax2']),
      sandboxMode: true,
      highestUnlockedStageIndex: 1,
      activeStageIndex: 0,
      slotA: 'ax2'
    });
    expect(incompat).toEqual({ cardId: 'ax1', clearIncompatibleSlot: true });
  });

  it('provides directional near-hints and 3-tier Socratic Atelier hint escalation', () => {
    const target = miniCourse.recipes[0]; // ax1 + cat1 -> thm1
    expect(computeDirectionalNearHint({ targetRecipe: target, idA: 'ax1', idB: 'ax2' })).toBe(
      'one_matches_target'
    );
    expect(computeDirectionalNearHint({ targetRecipe: target, idA: 'ax2', idB: 'thm2' })).toBe(
      'both_wrong'
    );

    expect(
      pickSocraticAtelierHint({ targetRecipe: target, tier: 1, slotA: null, slotB: null })
    ).toEqual({ tier: 1, highlightCardId: null, clearIncompatibleSlot: false });

    expect(
      pickSocraticAtelierHint({ targetRecipe: target, tier: 2, slotA: 'ax1', slotB: null })
    ).toEqual({ tier: 2, highlightCardId: 'cat1', clearIncompatibleSlot: false });

    expect(
      pickSocraticAtelierHint({ targetRecipe: target, tier: 3, slotA: 'ax2', slotB: null })
    ).toEqual({ tier: 3, highlightCardId: 'cat1', clearIncompatibleSlot: true });
  });
});
