import { X } from 'lucide-react';
import type { Locale, MathCard } from '../../types';
import { getCardText } from '../../utils/helpers';
import { MathText } from '../../utils/math';
import type { UiTextMap } from '../../i18n';

export interface BossMobileDockProps {
  cardA: MathCard | null | undefined;
  cardB: MathCard | null | undefined;
  slotA: string | null;
  slotB: string | null;
  locale: Locale;
  t: UiTextMap;
  onClearA: () => void;
  onClearB: () => void;
  onClearBoth: () => void;
}

export function BossMobileDock({
  cardA,
  cardB,
  slotA,
  slotB,
  locale,
  t,
  onClearA,
  onClearB,
  onClearBoth
}: BossMobileDockProps) {
  return (
    <div className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-2xl">
      <div className="flex items-center gap-2 max-w-lg mx-auto">
        <button
          type="button"
          onClick={() => slotA && onClearA()}
          aria-label={`${t.slotA}${cardA ? `: ${getCardText(cardA, locale).title}` : ''}`}
          className={`flex-1 min-w-0 px-2.5 py-2 rounded-xl border text-left text-[11px] truncate transition ${
            cardA
              ? 'bg-card border-brand/60 text-ink font-semibold'
              : 'bg-subtle border-dashed border-line-strong text-ink-muted'
          }`}
        >
          <span className="font-mono text-[9px] uppercase text-brand-text mr-1">A</span>
          {cardA ? <MathText content={getCardText(cardA, locale).title} /> : '—'}
        </button>
        <span className="text-ink-muted font-bold text-xs">+</span>
        <button
          type="button"
          onClick={() => slotB && onClearB()}
          aria-label={`${t.slotB}${cardB ? `: ${getCardText(cardB, locale).title}` : ''}`}
          className={`flex-1 min-w-0 px-2.5 py-2 rounded-xl border text-left text-[11px] truncate transition ${
            cardB
              ? 'bg-card border-success/60 text-ink font-semibold'
              : 'bg-subtle border-dashed border-line-strong text-ink-muted'
          }`}
        >
          <span className="font-mono text-[9px] uppercase text-theorem mr-1">B</span>
          {cardB ? <MathText content={getCardText(cardB, locale).title} /> : '—'}
        </button>
        {(slotA || slotB) && (
          <button
            type="button"
            onClick={onClearBoth}
            aria-label={t.tapToClear}
            className="w-8 h-8 rounded-lg bg-subtle border border-line text-ink-muted hover:text-ink flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
