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

export function getCategoryStyles(category: CardCategory) {
  switch (category) {
    case 'axiom':
      return {
        border: 'border-sky-500/40 hover:border-sky-400/80',
        bg: 'bg-gradient-to-br from-slate-900/95 via-slate-900 to-sky-950/40',
        badge: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
        accentText: 'text-sky-300',
        icon: '◆'
      };
    case 'catalyst':
      return {
        border: 'border-amber-500/45 hover:border-amber-400/85',
        bg: 'bg-gradient-to-br from-slate-900/95 via-slate-900 to-amber-950/35',
        badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
        accentText: 'text-amber-300',
        icon: '✦'
      };
    case 'theorem':
      return {
        border: 'border-emerald-500/45 hover:border-emerald-400/85',
        bg: 'bg-gradient-to-br from-slate-900/95 via-slate-900 to-emerald-950/35',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
        accentText: 'text-emerald-300',
        icon: '★'
      };
    case 'auxiliary':
      return {
        border: 'border-fuchsia-500/50 hover:border-fuchsia-400/90',
        bg: 'bg-gradient-to-br from-slate-900/95 via-slate-900 to-fuchsia-950/40',
        badge: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/30',
        accentText: 'text-fuchsia-300',
        icon: '❖'
      };
  }
}
