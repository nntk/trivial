import { describe, expect, it } from 'vitest';
import type { MathCard } from '../../types';
import {
  formatChapterRef,
  getCardText,
  getCategoryStyles,
  getLocalizedText,
  samePair,
  stripTrailingRef
} from '../helpers';

describe('helpers utilities', () => {
  it('matches card pairs regardless of order', () => {
    expect(samePair(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(samePair(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(samePair(['a', 'b'], ['a', 'c'])).toBe(false);
  });

  it('resolves localized text with deterministic fallback order', () => {
    expect(getLocalizedText({ de: 'Hallo', en: 'Hello' }, 'en')).toBe('Hello');
    expect(getLocalizedText({ de: 'Hallo', fr: 'Bonjour' }, 'it')).toBe('Hallo');
    expect(getLocalizedText({ fr: 'Bonjour' }, 'en')).toBe('Bonjour');
    expect(getLocalizedText(undefined, 'de')).toBe('');
  });

  it('resolves card text with fallback to id', () => {
    const card: MathCard = {
      id: 'c_test',
      chapterRef: '1.1',
      category: 'axiom',
      isStarter: true,
      text: {
        de: { title: 'Satz', shortDesc: 'Kurz', intuition: 'Int' }
      }
    };
    expect(getCardText(card, 'en').title).toBe('Satz');
    expect(getCardText({ ...card, text: {} as MathCard['text'] }, 'en').title).toBe('c_test');
  });

  it('returns semantic card-surface classes for every category', () => {
    for (const cat of ['axiom', 'catalyst', 'theorem', 'auxiliary'] as const) {
      const styles = getCategoryStyles(cat);
      expect(styles.bg).toBe(`card-surface-${cat}`);
      expect(styles.icon.length).toBeGreaterThan(0);
    }
  });

  it('strips trailing textbook references without touching formulas', () => {
    expect(stripTrailingRef('Reflexive Relation $\\preceq$ (Def. 1.10).')).toBe(
      'Reflexive Relation $\\preceq$'
    );
    expect(stripTrailingRef('Induktion für $n \\in \\mathbb{N}$ (Prop. 2.3).')).toBe(
      'Induktion für $n \\in \\mathbb{N}$'
    );
    expect(stripTrailingRef('Stetige Funktion (ohne Referenz)')).toBe(
      'Stetige Funktion (ohne Referenz)'
    );
  });

  it('formats chapter references per locale', () => {
    expect(formatChapterRef('Ch. 1.3, Def. 1.5', 'de')).toBe('Kap. 1.3, Def. 1.5');
    expect(formatChapterRef('Ch. 1.3, Def. 1.5', 'it')).toBe('Cap. 1.3, Def. 1.5');
    expect(formatChapterRef('Ch. 1.3, Def. 1.5', 'en')).toBe('Ch. 1.3, Def. 1.5');
    expect(formatChapterRef('Ch. 1.3, Def. 1.5', 'fr')).toBe('Ch. 1.3, Def. 1.5');
  });
});
