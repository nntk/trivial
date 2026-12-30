import type { Locale, MathCard } from '../../types';
import { MathText } from '../../utils/math';
import { getCardText } from '../../utils/helpers';
import type { UiTextMap } from '../../i18n';

export interface BossSynthesisSlotsProps {
  phase: 2 | 3;
  cardA: MathCard | null;
  cardB: MathCard | null;
  slotA: string | null;
  slotB: string | null;
  dragOverSlot: 'A' | 'B' | null;
  feedback: { type: 'error' | 'success' | 'hint'; message: string; key: number } | null;
  locale: Locale;
  t: UiTextMap;
  onClearA: () => void;
  onClearB: () => void;
  onSetDragOver: (slot: 'A' | 'B' | null) => void;
  onDropCard: (cardId: string, slot: 'A' | 'B') => void;
}

export function BossSynthesisSlots({
  phase,
  cardA,
  cardB,
  slotA,
  slotB,
  dragOverSlot,
  feedback,
  locale,
  t,
  onClearA,
  onClearB,
  onSetDragOver,
  onDropCard
}: BossSynthesisSlotsProps) {
  return (
    <div className="rounded-2xl bg-surface border border-line-subtle p-4 space-y-3">
      <p className="text-xs sm:text-sm text-ink-secondary font-medium">
        {phase === 2 ? t.phase2Instruction : t.phase3Instruction}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5">
        <div
          role="button"
          tabIndex={0}
          onClick={() => slotA && onClearA()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && slotA) {
              e.preventDefault();
              onClearA();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            onSetDragOver('A');
          }}
          onDragLeave={() => onSetDragOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            onSetDragOver(null);
            const cid = e.dataTransfer.getData('text/plain');
            if (cid) onDropCard(cid, 'A');
          }}
          className={`min-h-[66px] rounded-xl border border-dashed px-3.5 py-2.5 flex flex-col justify-center cursor-pointer transition ${
            dragOverSlot === 'A'
              ? 'border-brand bg-brand/10'
              : cardA
              ? 'border-solid border-brand/60 bg-card shadow-sm'
              : 'border-line-strong/70 bg-subtle/60 hover:border-line-strong'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-muted mb-0.5">
            <span className="font-semibold text-brand-text">{t.slotA}</span>
            {cardA && <span>{t.tapToClear}</span>}
          </div>
          {cardA ? (
            <div className="text-sm font-semibold text-ink">
              <MathText content={getCardText(cardA, locale).title} />
            </div>
          ) : (
            <div className="text-xs text-ink-muted italic">{t.tapOrDrop}</div>
          )}
        </div>

        <div className="text-center text-ink-muted font-semibold text-lg select-none">+</div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => slotB && onClearB()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && slotB) {
              e.preventDefault();
              onClearB();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            onSetDragOver('B');
          }}
          onDragLeave={() => onSetDragOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            onSetDragOver(null);
            const cid = e.dataTransfer.getData('text/plain');
            if (cid) onDropCard(cid, 'B');
          }}
          className={`min-h-[66px] rounded-xl border border-dashed px-3.5 py-2.5 flex flex-col justify-center cursor-pointer transition ${
            dragOverSlot === 'B'
              ? 'border-success bg-success/10'
              : cardB
              ? 'border-solid border-success/60 bg-card shadow-sm'
              : 'border-line-strong/70 bg-subtle/60 hover:border-line-strong'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-muted mb-0.5">
            <span className="font-semibold text-theorem">{t.slotB}</span>
            {cardB && <span>{t.tapToClear}</span>}
          </div>
          {cardB ? (
            <div className="text-sm font-semibold text-ink">
              <MathText content={getCardText(cardB, locale).title} />
            </div>
          ) : (
            <div className="text-xs text-ink-muted italic">{t.tapOrDrop}</div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          key={feedback.key}
          role={feedback.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`rounded-xl px-4 py-3 border text-xs sm:text-sm ${
            feedback.type === 'error'
              ? 'animate-shake bg-danger/10 border-danger/35 text-danger'
              : feedback.type === 'success'
              ? 'animate-pop bg-success/10 border-success/35 text-success'
              : 'bg-brand/10 border-brand/35 text-brand-text'
          }`}
        >
          <MathText content={feedback.message} />
        </div>
      )}
    </div>
  );
}
