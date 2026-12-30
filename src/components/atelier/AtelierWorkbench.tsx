import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Locale, MathCard, SynthesisRecipe } from '../../types';
import { MathText } from '../../utils/math';
import { formatChapterRef, getCardText, getCategoryStyles, stripTrailingRef } from '../../utils/helpers';
import { ActiveTargetBanner } from './ActiveTargetBanner';
import type { UiTextMap } from '../../i18n';

export interface AtelierDesktopWorkbenchProps {
  hasTargetBanner: boolean;
  targetRecipe: SynthesisRecipe | null;
  targetCard: MathCard | null;
  targetIndex: number;
  totalTargets: number;
  atelierHintTier: 0 | 1 | 2 | 3;
  atelierHintText: string | null;
  onPrevTarget?: () => void;
  onNextTarget?: () => void;
  onAdvanceAtelierHint?: () => void;
  slotA: string | null;
  slotB: string | null;
  slotACard: MathCard | null;
  slotBCard: MathCard | null;
  unlockedSet: Set<string>;
  synthFx: 'idle' | 'success' | 'fizzle';
  locale: Locale;
  t: UiTextMap;
  onPlaceInSlot: (cardId: string, preferred?: 'A' | 'B') => void;
  onClearSlotA: () => void;
  onClearSlotB: () => void;
  onClearBothSlots: () => void;
  inlineFeedback: React.ReactNode;
}

export function AtelierDesktopWorkbench(props: AtelierDesktopWorkbenchProps) {
  const {
    hasTargetBanner,
    targetRecipe,
    targetCard,
    targetIndex,
    totalTargets,
    atelierHintTier,
    atelierHintText,
    onPrevTarget,
    onNextTarget,
    onAdvanceAtelierHint,
    slotA,
    slotB,
    slotACard,
    slotBCard,
    unlockedSet,
    synthFx,
    locale,
    t,
    onPlaceInSlot,
    onClearSlotA,
    onClearSlotB,
    onClearBothSlots,
    inlineFeedback
  } = props;
  const [dragOverSlot, setDragOverSlot] = useState<'A' | 'B' | null>(null);
  const nextTargetSlot: 'A' | 'B' | null = !slotA ? 'A' : !slotB ? 'B' : null;
  const bothPopulated = Boolean(slotACard && slotBCard);

  return (
    <section
      data-tour="atelier-workbench"
      className="hidden md:block shrink-0 w-full min-w-0 px-5 pt-2.5 pb-2.5 border-b border-line-subtle bg-surface/60 backdrop-blur-md"
    >
      <div
        className={
          hasTargetBanner
            ? 'grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] items-stretch gap-3 min-w-0'
            : 'w-full min-w-0'
        }
      >
        {hasTargetBanner && targetRecipe && targetCard && (
          <ActiveTargetBanner
            targetRecipe={targetRecipe}
            targetCard={targetCard}
            targetIndex={targetIndex}
            totalTargets={totalTargets}
            hintTier={atelierHintTier}
            hintText={atelierHintText}
            locale={locale}
            t={t}
            onPrevTarget={onPrevTarget!}
            onNextTarget={onNextTarget!}
            onAdvanceHint={onAdvanceAtelierHint!}
          />
        )}

        <div className="flex flex-col justify-center gap-1.5 min-w-0 rounded-xl bg-surface/85 border border-line-subtle p-2.5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5 min-w-0">
            <div
              role="button"
              tabIndex={0}
              aria-label={t.slotA}
              onClick={() => slotA && onClearSlotA()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && slotA) {
                  e.preventDefault();
                  onClearSlotA();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverSlot('A');
              }}
              onDragLeave={() => setDragOverSlot(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverSlot(null);
                const cid = e.dataTransfer.getData('text/plain');
                if (cid && unlockedSet.has(cid)) onPlaceInSlot(cid, 'A');
              }}
              className={`min-h-[68px] rounded-xl border border-dashed px-3 py-2 flex flex-col justify-center cursor-pointer transition min-w-0 ${
                dragOverSlot === 'A'
                  ? 'border-brand bg-brand/10 scale-[1.01]'
                  : slotACard
                  ? 'border-solid border-brand/70 bg-card shadow-sm'
                  : nextTargetSlot === 'A'
                  ? 'border-brand/60 bg-brand/[0.04] hover:border-brand'
                  : 'border-slate-500/75 bg-subtle/60 hover:border-line-strong'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-ink-secondary mb-0.5">
                <span className="font-semibold text-brand-text">{t.slotA}</span>
                {slotACard && <span className="text-[10px]">{t.tapToClear}</span>}
              </div>
              <AnimatePresence mode="wait">
                {slotACard ? (
                  <motion.div
                    key={slotACard.id}
                    initial={{ opacity: 0, scale: 0.94, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                    className="text-xs sm:text-sm font-semibold text-ink leading-snug break-words"
                  >
                    <MathText content={getCardText(slotACard, locale).title} />
                  </motion.div>
                ) : (
                  <motion.div
                    key="empty-a"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-xs text-ink-secondary/85 italic"
                  >
                    {t.tapOrDrop}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="flex flex-col items-center justify-center gap-0.5 px-0.5">
              <motion.span
                animate={
                  synthFx === 'success'
                    ? { scale: [1, 1.35, 1], rotate: [0, 90, 0] }
                    : synthFx === 'fizzle'
                    ? { x: [0, -5, 5, -3, 0] }
                    : bothPopulated
                    ? { scale: [1, 1.08, 1] }
                    : { scale: 1 }
                }
                transition={{ duration: 0.32 }}
                className={`w-8 h-8 rounded-full border font-semibold flex items-center justify-center text-base transition-colors ${
                  synthFx === 'success'
                    ? 'bg-success/20 border-success text-success'
                    : synthFx === 'fizzle'
                    ? 'bg-danger/20 border-danger text-danger'
                    : bothPopulated
                    ? 'bg-brand/15 border-brand/70 text-brand-text'
                    : 'bg-subtle border-line text-ink-muted'
                }`}
              >
                +
              </motion.span>
              {(slotA || slotB) && (
                <button
                  type="button"
                  onClick={onClearBothSlots}
                  className="text-[11px] text-ink-secondary hover:text-ink underline"
                >
                  {t.clearSlots}
                </button>
              )}
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-label={t.slotB}
              onClick={() => slotB && onClearSlotB()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && slotB) {
                  e.preventDefault();
                  onClearSlotB();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverSlot('B');
              }}
              onDragLeave={() => setDragOverSlot(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverSlot(null);
                const cid = e.dataTransfer.getData('text/plain');
                if (cid && unlockedSet.has(cid)) onPlaceInSlot(cid, 'B');
              }}
              className={`min-h-[68px] rounded-xl border border-dashed px-3 py-2 flex flex-col justify-center cursor-pointer transition min-w-0 ${
                dragOverSlot === 'B'
                  ? 'border-success bg-success/10 scale-[1.01]'
                  : slotBCard
                  ? 'border-solid border-success/70 bg-card shadow-sm'
                  : nextTargetSlot === 'B'
                  ? 'border-brand/60 bg-brand/[0.04] hover:border-brand'
                  : 'border-slate-500/75 bg-subtle/60 hover:border-line-strong'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-ink-secondary mb-0.5">
                <span className="font-semibold text-theorem">{t.slotB}</span>
                {slotBCard && <span className="text-[10px]">{t.tapToClear}</span>}
              </div>
              <AnimatePresence mode="wait">
                {slotBCard ? (
                  <motion.div
                    key={slotBCard.id}
                    initial={{ opacity: 0, scale: 0.94, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                    className="text-xs sm:text-sm font-semibold text-ink leading-snug break-words"
                  >
                    <MathText content={getCardText(slotBCard, locale).title} />
                  </motion.div>
                ) : (
                  <motion.div
                    key="empty-b"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-xs text-ink-secondary/85 italic"
                  >
                    {t.tapOrDrop}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {inlineFeedback}
        </div>
      </div>
    </section>
  );
}

export interface AtelierMobileDockProps {
  slotA: string | null;
  slotB: string | null;
  slotACard: MathCard | null;
  slotBCard: MathCard | null;
  synthFx: 'idle' | 'success' | 'fizzle';
  locale: Locale;
  t: UiTextMap;
  onClearSlotA: () => void;
  onClearSlotB: () => void;
  onClearBothSlots: () => void;
  inlineFeedback: React.ReactNode;
}

export function AtelierMobileDock({
  slotA,
  slotB,
  slotACard,
  slotBCard,
  synthFx,
  locale,
  t,
  onClearSlotA,
  onClearSlotB,
  onClearBothSlots,
  inlineFeedback
}: AtelierMobileDockProps) {
  const nextTargetSlot: 'A' | 'B' | null = !slotA ? 'A' : !slotB ? 'B' : null;
  const bothPopulated = Boolean(slotACard && slotBCard);

  return (
    <div
      data-tour="atelier-workbench-mobile"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-slate-700/90 shadow-[0_-6px_16px_rgba(0,0,0,0.5)] pt-2.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      {inlineFeedback}
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
        <button
          type="button"
          onClick={() => slotA && onClearSlotA()}
          className={`min-h-[52px] text-left rounded-xl border-2 border-dashed px-2.5 py-1.5 flex flex-col justify-center transition active:scale-[0.98] min-w-0 ${
            slotACard
              ? 'border-solid border-amber-400/90 bg-slate-900 shadow-md shadow-amber-500/15'
              : nextTargetSlot === 'A'
              ? 'border-amber-400/75 bg-amber-500/[0.06]'
              : 'border-slate-500/80 bg-slate-900/75'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider mb-0.5">
            <span className="font-bold text-amber-300">{t.slotA}</span>
            {slotACard && <span className="text-slate-300">✕</span>}
          </div>
          <div className="text-xs font-bold text-white leading-snug line-clamp-2 break-words">
            {slotACard ? (
              <MathText content={getCardText(slotACard, locale).title} />
            ) : (
              <span className="font-normal text-slate-300 italic">{t.tapToPlace || 'Tap a card'}</span>
            )}
          </div>
        </button>

        <div className="flex flex-col items-center justify-center gap-1">
          <motion.span
            animate={
              synthFx === 'success'
                ? { scale: [1, 1.35, 1] }
                : synthFx === 'fizzle'
                ? { x: [0, -4, 4, 0] }
                : { scale: 1 }
            }
            transition={{ duration: 0.3 }}
            className={`w-8 h-8 rounded-full border font-bold flex items-center justify-center text-base transition-colors ${
              synthFx === 'success'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : synthFx === 'fizzle'
                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                : bothPopulated
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-900 border-slate-600 text-slate-400'
            }`}
          >
            +
          </motion.span>
          {(slotA || slotB) && (
            <button
              type="button"
              onClick={onClearBothSlots}
              className="text-[11px] font-semibold text-slate-300 underline"
            >
              {t.clearSlots}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => slotB && onClearSlotB()}
          className={`min-h-[52px] text-left rounded-xl border-2 border-dashed px-2.5 py-1.5 flex flex-col justify-center transition active:scale-[0.98] min-w-0 ${
            slotBCard
              ? 'border-solid border-emerald-400/90 bg-slate-900 shadow-md shadow-emerald-500/15'
              : nextTargetSlot === 'B'
              ? 'border-amber-400/75 bg-amber-500/[0.06]'
              : 'border-slate-500/80 bg-slate-900/75'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider mb-0.5">
            <span className="font-bold text-emerald-300">{t.slotB}</span>
            {slotBCard && <span className="text-slate-300">✕</span>}
          </div>
          <div className="text-xs font-bold text-white leading-snug line-clamp-2 break-words">
            {slotBCard ? (
              <MathText content={getCardText(slotBCard, locale).title} />
            ) : (
              <span className="font-normal text-slate-300 italic">{t.tapToPlace || 'Tap a card'}</span>
            )}
          </div>
        </button>
      </div>
    </div>
  );
}

export interface AtelierCardDeckProps {
  groupedCards: Array<{
    key: string;
    title: string;
    icon: string;
    color: string;
    items: MathCard[];
  }>;
  recipeByOutput: Record<string, SynthesisRecipe>;
  slotA: string | null;
  slotB: string | null;
  hintCardId: string | null;
  recentlyUnlockedSet: Set<string>;
  canDrag: boolean;
  locale: Locale;
  t: UiTextMap;
  onPlaceInSlot: (cardId: string) => void;
  onInspectCard: (params: {
    cardId: string;
    recipe: SynthesisRecipe | null;
    isNew: boolean;
  }) => void;
}

export function AtelierCardDeck({
  groupedCards,
  recipeByOutput,
  slotA,
  slotB,
  hintCardId,
  recentlyUnlockedSet,
  canDrag,
  locale,
  t,
  onPlaceInSlot,
  onInspectCard
}: AtelierCardDeckProps) {
  if (groupedCards.length === 0) {
    return <div className="text-center py-10 text-sm text-ink-secondary">{t.noMatches}</div>;
  }

  return (
    <div className="space-y-4 sm:space-y-5 pb-48 md:pb-8 min-w-0">
      {groupedCards.map((group) => (
        <div key={group.key} className="space-y-2 sm:space-y-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className={`text-xs sm:text-sm uppercase tracking-wider font-bold ${group.color}`}>
              {group.icon} {group.title}
            </h3>
            <span className="text-xs text-ink-secondary font-mono">({group.items.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 min-w-0">
            {group.items.map((card) => {
              const styles = getCategoryStyles(card.category);
              const inSlot = slotA === card.id ? 'A' : slotB === card.id ? 'B' : null;
              const isHinted = hintCardId === card.id;
              const isRecentlyUnlocked = recentlyUnlockedSet.has(card.id);
              const cardTxt = getCardText(card, locale);
              const cleanDesc = stripTrailingRef(cardTxt.shortDesc);
              return (
                <div
                  key={card.id}
                  draggable={canDrag}
                  onDragStart={
                    canDrag ? (e) => e.dataTransfer.setData('text/plain', card.id) : undefined
                  }
                  className={`math-card relative rounded-xl border p-3 sm:p-3.5 select-none flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0 transition-shadow ${styles.bg} ${styles.border} ${
                    isHinted ? 'hint-glow' : isRecentlyUnlocked ? 'new-card-shimmer' : ''
                  } ${inSlot ? 'ring-2 ring-amber-400' : 'hover:shadow-md'}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded border ${styles.badge} truncate`}
                      >
                        <span>{styles.icon}</span>
                        <span>{formatChapterRef(card.chapterRef, locale)}</span>
                      </span>
                      {isRecentlyUnlocked && (
                        <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 shrink-0">
                          {t.newBadge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {inSlot && (
                        <span className="text-xs font-black px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                          {inSlot}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectCard({
                            cardId: card.id,
                            recipe: recipeByOutput[card.id] || null,
                            isNew: false
                          });
                        }}
                        className="relative z-10 w-9 h-9 md:w-7 md:h-7 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center transition border border-slate-600/80"
                        title={`${t.inspectBtn}: ${cardTxt.title}`}
                        aria-label={`${t.inspectBtn}: ${cardTxt.title}`}
                      >
                        i
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlaceInSlot(card.id)}
                    aria-pressed={Boolean(inSlot)}
                    className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 rounded-lg after:absolute after:inset-0 after:rounded-xl after:content-[''] min-w-0"
                  >
                    <div className="text-[15px] sm:text-base font-bold text-white leading-snug break-words">
                      <MathText content={cardTxt.title} />
                    </div>
                    <p className="mt-1 text-[13px] sm:text-sm text-slate-200/95 leading-relaxed break-words">
                      <MathText content={cleanDesc} />
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
