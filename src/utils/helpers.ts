import type { CardCategory, CardTextContent, Locale, MathCard } from '../types';

export function samePair(a: [string, string], b: [string, string]): boolean {
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

export function getCardText(card: MathCard, locale: Locale): CardTextContent {
  return (
    card.text[locale] ??
    card.text.de ??
    card.text.en ??
    card.text.fr ??
    card.text.it ?? { title: card.id, shortDesc: '', intuition: '' }
  );
}

export function getLocalizedText(
  map: Partial<Record<Locale, string>> | undefined,
  locale: Locale
): string {
  if (!map) return '';
  return map[locale] ?? map.de ?? map.en ?? map.fr ?? map.it ?? '';
}

const TRAILING_REF_RE =
  /\s*\((?:Def|Prop|Satz|Lemma|Kor|Bsp|Bem|Thm|Cor)\.?\s*[0-9.a-zA-Z-]+\)\.?$/;

/** Removes redundant trailing textbook references like `(Def. 1.5).` from card descriptions. */
export function stripTrailingRef(text: string): string {
  return text.replace(TRAILING_REF_RE, '').trim();
}

/** Localizes leading `Ch.` prefix (`Kap.` in German, `Cap.` in Italian). */
export function formatChapterRef(ref: string, locale: Locale): string {
  if (locale === 'de') return ref.replace(/^Ch\.\s*/i, 'Kap. ');
  if (locale === 'it') return ref.replace(/^Ch\.\s*/i, 'Cap. ');
  return ref;
}

export function getCategoryStyles(category: CardCategory) {
  switch (category) {
    case 'axiom':
      return {
        border: 'border-sky-500/40 hover:border-sky-400/80',
        bg: 'card-surface-axiom',
        badge: 'bg-sky-500/15 text-axiom border-sky-400/30',
        accentText: 'text-axiom',
        icon: '◆'
      };
    case 'catalyst':
      return {
        border: 'border-amber-500/45 hover:border-amber-400/85',
        bg: 'card-surface-catalyst',
        badge: 'bg-amber-500/15 text-brand-text border-amber-400/30',
        accentText: 'text-brand-text',
        icon: '✦'
      };
    case 'theorem':
      return {
        border: 'border-emerald-500/45 hover:border-emerald-400/85',
        bg: 'card-surface-theorem',
        badge: 'bg-emerald-500/15 text-success border-emerald-400/30',
        accentText: 'text-success',
        icon: '★'
      };
    case 'auxiliary':
      return {
        border: 'border-fuchsia-500/50 hover:border-fuchsia-400/90',
        bg: 'card-surface-auxiliary',
        badge: 'bg-fuchsia-500/15 text-auxiliary border-fuchsia-400/30',
        accentText: 'text-auxiliary',
        icon: '❖'
      };
  }
}
