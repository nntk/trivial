import { describe, expect, it } from 'vitest';
import {
  assembleCourseFromRaw,
  cloneJson,
  getItemOverlayKey,
  isLocaleMap,
  mergeLocaleOverlay
} from '../../data/courseAssembly';

describe('courseAssembly', () => {
  it('detects string and card-text locale maps accurately', () => {
    expect(isLocaleMap({ de: 'Hallo' })).toBe(true);
    expect(isLocaleMap({ de: 'Hallo', en: 'Hello' })).toBe(true);
    expect(isLocaleMap({ en: 'Missing de' })).toBe(false);
    expect(isLocaleMap({ de: { title: 'T', shortDesc: 'S', intuition: 'I' } })).toBe(true);
    expect(isLocaleMap({ de: { title: 'T' } })).toBe(false);
  });

  it('computes overlay keys for id, key, and unordered 2-input pairs', () => {
    expect(getItemOverlayKey({ id: 'card_1' })).toBe('card_1');
    expect(getItemOverlayKey({ key: 'Ch. 1' })).toBe('Ch. 1');
    expect(getItemOverlayKey({ inputs: ['b', 'a'] })).toBe('a+b');
    expect(getItemOverlayKey({ inputs: ['a', 'b'] })).toBe('a+b');
    expect(getItemOverlayKey({})).toBeNull();
  });

  it('merges ID-keyed overlays cleanly and reports shape/missing-key errors', () => {
    const base = {
      title: { de: 'Titel' },
      cards: [
        {
          id: 'c1',
          text: { de: { title: 'T1', shortDesc: 'S1', intuition: 'I1' } }
        }
      ]
    };
    const copy = cloneJson(base);
    const errs: string[] = [];
    mergeLocaleOverlay(
      copy,
      {
        title: 'Title',
        cards: {
          c1: {
            text: { title: 'T1-en', shortDesc: 'S1-en', intuition: 'I1-en' }
          }
        }
      },
      'en',
      '',
      errs
    );
    expect(errs).toEqual([]);
    expect((copy.title as Record<string, string>).en).toBe('Title');
    expect((copy.cards[0].text as Record<string, { title: string }>).en.title).toBe('T1-en');
    // Original object untouched
    expect('en' in base.title).toBe(false);

    const badErrs: string[] = [];
    mergeLocaleOverlay(
      cloneJson(base),
      {
        title: 'Title',
        cards: {
          unknown_id: { text: { title: 'X', shortDesc: 'Y', intuition: 'Z' } }
        }
      },
      'en',
      '',
      badErrs
    );
    expect(badErrs.length).toBeGreaterThan(0);
  });

  it('assembles a complete CourseData object from raw slices', () => {
    const assembled = assembleCourseFromRaw({
      meta: {
        courseId: 'trivial_asm_v1',
        defaultLocale: 'de',
        shortLabel: { de: 'A' },
        title: { de: 'Asm' },
        subtitle: { de: 'Sub' },
        chapters: [{ key: 'Ch. 1', label: { de: 'Kap 1' } }],
        stageFiles: ['01.json']
      },
      stages: [
        {
          id: 's1',
          key: 'Ch. 1',
          chapterPrefixes: ['1.'],
          shortTitle: { de: 'K1' },
          label: { de: 'Kap 1' },
          cards: [
            { id: 'x', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'X', shortDesc: '', intuition: '' } } },
            { id: 'y', chapterRef: '1.2', category: 'theorem', isStarter: false, text: { de: { title: 'Y', shortDesc: '', intuition: '' } } }
          ],
          recipes: [{ id: 'r1', inputs: ['x', 'x'], outputCardId: 'y', reactionExplanation: { de: 'R' } }],
          nearMisses: []
        }
      ],
      bosses: { auxiliaryCards: [], bosses: [] },
      exercises: [{ exercises: [] }],
      counterexamples: { counterexamples: [] }
    });
    expect(assembled.courseId).toBe('trivial_asm_v1');
    expect(assembled.chapterStages[0].starterCardIds).toEqual(['x']);
    expect(assembled.chapterStages[0].theoremIds).toEqual(['y']);
    expect(assembled.recipes).toHaveLength(1);
  });
});
