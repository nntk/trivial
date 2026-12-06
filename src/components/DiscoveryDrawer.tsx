import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import type { ChapterStage, Locale, MathCard, SynthesisRecipe } from '../types';
import { MathText } from '../utils/math';
import { getCardText, getCategoryStyles, getLocalizedText } from '../utils/helpers';

export interface DiscoveryDrawerProps {
  card: MathCard | null;
  recipe: SynthesisRecipe | null;
  isNew: boolean;
  unlockedStage?: ChapterStage | null;
  allStagesCleared?: boolean;
  downstreamCards?: Array<{ card: MathCard; unlocked: boolean }>;
  cardMap: Record<string, MathCard>;
  locale: Locale;
  t: Record<string, string>;
  onClose: () => void;
  onAskAi?: (card: MathCard) => void;
}

export function DiscoveryDrawer({
  card,
  recipe,
  isNew,
  unlockedStage,
  allStagesCleared,
  downstreamCards = [],
  cardMap,
  locale,
  t,
  onClose,
  onAskAi
}: DiscoveryDrawerProps) {
  useEffect(() => {
    if (!card) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus();
      }
    };
  }, [card, onClose]);

  const styles = card ? getCategoryStyles(card.category) : null;
  const cardText = card ? getCardText(card, locale) : null;
  const catLabel = card
    ? card.category === 'axiom'
      ? t.catAxiom
      : card.category === 'catalyst'
      ? t.catCatalyst
      : card.category === 'theorem'
      ? t.catTheorem
      : t.catAuxiliary
    : '';

  return (
    <AnimatePresence>
      {card && styles && cardText && (
        <motion.div
          key="discovery-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm pt-[env(safe-area-inset-top)] sm:p-4"
          onClick={onClose}
        >
          <motion.div
            key={card.id}
            role="dialog"
            aria-modal="true"
            aria-label={cardText.title}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className={`w-full sm:max-w-xl max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-slate-900 border shadow-2xl pb-[env(safe-area-inset-bottom)] sm:pb-0 ${
              isNew
                ? 'border-emerald-400/60 shadow-emerald-500/20'
                : 'border-slate-700/80'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top accent ribbon */}
            <div
              className={`px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3 ${
                isNew
                  ? 'bg-gradient-to-r from-emerald-950/70 via-slate-900 to-amber-950/40'
                  : 'bg-slate-900/90'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {isNew && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 shadow-sm shadow-emerald-500/20">
                      <Sparkles className="w-3 h-3" />
                      <span>{t.newDiscovery}</span>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border ${styles.badge}`}
                  >
                    <span>{styles.icon}</span>
                    <span>{catLabel}</span>
                  </span>
                  <span className="text-xs font-mono text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded">
                    {card.chapterRef}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-100 leading-snug">
                  <MathText content={cardText.title} />
                </h2>
              </div>
              <button
                onClick={onClose}
                className="shrink-0 w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Chapter Unlocked Celebration Banner inside Drawer */}
              {(unlockedStage || allStagesCleared) && (
                <div className="rounded-xl bg-amber-950/35 border border-amber-400/50 p-3.5 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    {allStagesCleared ? `🏆 ${t.allChaptersCleared}` : `🎉 ${t.chapterCleared}`}
                  </div>
                  {unlockedStage && (
                    <>
                      <div className="text-sm font-semibold text-amber-100">
                        {t.nextChapterUnlocked}: {getLocalizedText(unlockedStage.label, locale)}
                      </div>
                      {unlockedStage.starterCardIds.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[11px] text-amber-200/80 font-medium">
                            {t.newStartersGranted}:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {unlockedStage.starterCardIds.map((sid) => {
                              const sc = cardMap[sid];
                              const st = sc ? getCategoryStyles(sc.category) : null;
                              return (
                                <span
                                  key={sid}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border ${
                                    st
                                      ? st.badge
                                      : 'bg-slate-800 text-slate-200 border-slate-700'
                                  }`}
                                >
                                  <span>{st ? st.icon : '◆'}</span>
                                  <span>
                                    <MathText
                                      content={sc ? getCardText(sc, locale).title : sid}
                                    />
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Formal LaTeX statement */}
              {card.formulaLatex && (
                <div className="rounded-xl bg-slate-950/95 border border-slate-700/85 px-4 py-3.5">
                  <div className="text-xs uppercase tracking-wider font-semibold text-slate-300 mb-1">
                    {t.formalStatement}
                  </div>
                  <div className="text-white text-base sm:text-lg overflow-x-auto">
                    <MathText content={`$$${card.formulaLatex}$$`} />
                  </div>
                </div>
              )}

              {/* Why these combine (if recipe exists) */}
              {recipe && (
                <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/30 p-4 space-y-2.5">
                  <div className="text-xs uppercase tracking-wider font-semibold text-emerald-300">
                    {t.whyCombine}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="px-2 py-1 rounded-md bg-slate-800/90 border border-slate-700 text-slate-200">
                      <MathText
                        content={
                          cardMap[recipe.inputs[0]]
                            ? getCardText(cardMap[recipe.inputs[0]], locale).title
                            : recipe.inputs[0]
                        }
                      />
                    </span>
                    <span className="text-amber-400 font-bold">+</span>
                    <span className="px-2 py-1 rounded-md bg-slate-800/90 border border-slate-700 text-slate-200">
                      <MathText
                        content={
                          cardMap[recipe.inputs[1]]
                            ? getCardText(cardMap[recipe.inputs[1]], locale).title
                            : recipe.inputs[1]
                        }
                      />
                    </span>
                  </div>
                  <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
                    <MathText content={getLocalizedText(recipe.reactionExplanation, locale)} />
                  </p>
                </div>
              )}

              {/* Mathematical intuition */}
              <div className="rounded-xl bg-slate-800/55 border border-slate-700/80 p-4 space-y-1.5">
                <div className="text-xs uppercase tracking-wider font-semibold text-amber-300">
                  {t.intuitionTitle}
                </div>
                <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
                  <MathText content={cardText.intuition} />
                </p>
              </div>

              {/* Downstream Unlocks Preview */}
              {downstreamCards.length > 0 && (
                <div className="rounded-xl bg-slate-950/75 border border-slate-800/90 p-3.5 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-sky-300">
                    ↓ {t.unlocksNextLabel} ({downstreamCards.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {downstreamCards.slice(0, 5).map(({ card: dc, unlocked }) => (
                      <span
                        key={dc.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border ${
                          unlocked
                            ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
                            : 'bg-slate-900 border-slate-700/80 text-slate-400'
                        }`}
                      >
                        <span>{unlocked ? '★' : '✦'}</span>
                        <span>
                          <MathText content={getCardText(dc, locale).title} />
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between gap-2">
              {onAskAi ? (
                <button
                  onClick={() => onAskAi(card)}
                  className="px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-xs sm:text-sm font-semibold transition active:scale-95"
                >
                  ✨ {t.askAiBtn}
                </button>
              ) : (
                <span />
              )}
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition active:scale-95"
              >
                {t.close}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
