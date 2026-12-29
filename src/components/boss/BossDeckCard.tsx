import type { Locale, MathCard } from '../../types';
import { getCardText, getCategoryStyles } from '../../utils/helpers';
import { MathText } from '../../utils/math';

export interface BossDeckCardProps {
  card: MathCard;
  inSlot: 'A' | 'B' | null;
  isHinted: boolean;
  canDrag: boolean;
  showFormula?: boolean;
  locale: Locale;
  onPlace: (cardId: string) => void;
}

export function BossDeckCard({
  card,
  inSlot,
  isHinted,
  canDrag,
  showFormula = false,
  locale,
  onPlace
}: BossDeckCardProps) {
  const styles = getCategoryStyles(card.category);
  const txt = getCardText(card, locale);

  return (
    <div
      role="button"
      tabIndex={0}
      data-boss-card-id={card.id}
      draggable={canDrag}
      onDragStart={canDrag ? (e) => e.dataTransfer.setData('text/plain', card.id) : undefined}
      onClick={() => onPlace(card.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlace(card.id);
        }
      }}
      className={`math-card relative cursor-pointer rounded-xl border p-3 select-none ${styles.bg} ${styles.border} ${
        isHinted ? 'hint-glow' : ''
      } ${inSlot ? 'ring-2 ring-brand' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-mono text-ink-muted">{card.chapterRef}</span>
        {inSlot && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand text-ink-inverse">
            {inSlot}
          </span>
        )}
      </div>
      <div className="text-sm font-semibold text-ink leading-snug">
        <MathText content={txt.title} />
      </div>
      {showFormula ? (
        card.formulaLatex && (
          <div className="mt-1.5 text-xs text-ink-secondary overflow-x-auto">
            <MathText content={`$${card.formulaLatex}$`} />
          </div>
        )
      ) : (
        <div className="text-xs text-ink-muted mt-0.5 line-clamp-2">
          <MathText content={txt.shortDesc} />
        </div>
      )}
    </div>
  );
}
