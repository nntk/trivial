import { describe, expect, it } from 'vitest';
import type { CourseData } from '../../types';
import { canonicalPairKey, computeNodeLineage, getCourseIndex } from '../courseIndex';

const fixture: CourseData = {
  courseId: 'idx_test',
  defaultLocale: 'de',
  shortLabel: { de: 'T' },
  title: { de: 'T' },
  subtitle: { de: 'T' },
  chapters: [{ key: 'Ch. 1', label: { de: 'Ch. 1' } }],
  chapterStages: [
    {
      id: 's1',
      key: 'Ch. 1',
      chapterPrefixes: ['1.'],
      shortTitle: { de: 'Ch. 1' },
      label: { de: 'Ch. 1' },
      starterCardIds: ['a', 'b'],
      theoremIds: ['c']
    },
    {
      id: 's2',
      key: 'Ch. 2',
      chapterPrefixes: ['2.'],
      shortTitle: { de: 'Ch. 2' },
      label: { de: 'Ch. 2' },
      starterCardIds: [],
      theoremIds: ['d']
    }
  ],
  cards: [
    { id: 'a', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'A', shortDesc: '', intuition: '' } } },
    { id: 'b', chapterRef: '1.2', category: 'catalyst', isStarter: true, text: { de: { title: 'B', shortDesc: '', intuition: '' } } },
    { id: 'c', chapterRef: '1.3', category: 'theorem', isStarter: false, text: { de: { title: 'C', shortDesc: '', intuition: '' } } },
    { id: 'd', chapterRef: '2.1', category: 'theorem', isStarter: false, text: { de: { title: 'D', shortDesc: '', intuition: '' } } },
    { id: 'aux', chapterRef: 'B1', category: 'auxiliary', isStarter: false, text: { de: { title: 'Aux', shortDesc: '', intuition: '' } } }
  ],
  recipes: [
    { id: 'r1', inputs: ['a', 'b'], outputCardId: 'c', reactionExplanation: { de: 'R1' } },
    { id: 'r2', inputs: ['c', 'b'], outputCardId: 'd', reactionExplanation: { de: 'R2' } }
  ],
  nearMisses: [
    { inputs: ['a', 'c'], explanation: { de: 'NM' } }
  ],
  bosses: [],
  exercises: [
    {
      id: 'e1',
      stageId: 's1',
      difficulty: 'warmup',
      kind: 'true_false',
      relatedCardIds: ['c'],
      title: { de: 'E1' },
      prompt: { de: 'P' },
      correctBool: true,
      hints: [],
      solution: { de: 'S' }
    }
  ]
};

describe('courseIndex', () => {
  it('computes symmetric canonical pair keys', () => {
    expect(canonicalPairKey('a', 'b')).toBe(canonicalPairKey('b', 'a'));
    expect(canonicalPairKey('z', 'a')).not.toBe('z\u0000a');
  });

  it('builds and caches O(1) lookup maps excluding auxiliary cards from totalCollectible', () => {
    const idx1 = getCourseIndex(fixture);
    const idx2 = getCourseIndex(fixture);
    expect(idx1).toBe(idx2);
    expect(idx1.totalCollectible).toBe(4);
    expect(idx1.recipeByPair.get(canonicalPairKey('b', 'a'))?.outputCardId).toBe('c');
    expect(idx1.nearMissByPair.get(canonicalPairKey('c', 'a'))?.explanation.de).toBe('NM');
    expect(idx1.stageIndexByCardId['c']).toBe(0);
    expect(idx1.stageIndexByCardId['d']).toBe(1);
    expect(idx1.incomingByCardId.get('c')).toEqual(['a', 'b']);
    expect(idx1.outgoingByCardId.get('b')).toEqual(['c', 'd']);
    expect(idx1.linkedExerciseCountByCardId['c']).toBe(1);
    expect(idx1.exercisesByStageId.get('s1')).toHaveLength(1);
  });

  it('computes transitive upstream and downstream lineage safely including cycles', () => {
    const edges = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'd' },
      { from: 'c', to: 'a' } // synthetic cycle to ensure termination
    ];
    const lineage = computeNodeLineage('b', edges);
    expect(lineage.ancestors.has('a')).toBe(true);
    expect(lineage.descendants.has('c')).toBe(true);
    expect(lineage.descendants.has('d')).toBe(true);
    expect(lineage.upstreamEdges.has('a->b')).toBe(true);
    expect(lineage.downstreamEdges.has('b->c')).toBe(true);

    const empty = computeNodeLineage(null, edges);
    expect(empty.ancestors.size).toBe(0);
    expect(empty.descendants.size).toBe(0);
  });
});
