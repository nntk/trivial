import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownRight, Check, Lock, Sparkles, Trophy, X } from 'lucide-react';
import type { ChapterStage, Locale, MathCard, SynthesisRecipe } from '../types';
import { MathText } from '../utils/math';
import { formatChapterRef, getCardText, getLocalizedText } from '../utils/helpers';

const VisualLabHost = lazy(() =>
  import('./visuals/VisualLabHost').then((m) => ({ default: m.VisualLabHost }))
);

export interface DiscoveryDrawerProps {
  card: MathCard | null;
  recipe: SynthesisRecipe | null;
  isNew: boolean;
  unlockedStage?: ChapterStage | null;
  allStagesCleared?: boolean;
  downstreamCards?: Array<{ card: MathCard; unlocked: boolean }>;
  cardMap: Record<string, MathCard>;
  completedVisualChallenges?: Set<string>;
  locale: Locale;
  t: Record<string, string>;
  onClose: () => void;
  onCompleteVisualChallenge?: (challengeKey: string, xpReward?: number) => void;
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
  completedVisualChallenges,
  locale,
  t,
  onClose,
  onCompleteVisualChallenge,
  onAskAi
}: DiscoveryDrawerProps) {
  const [showVisualLab, setShowVisualLab] = useState(false);
  useEffect(() => {
    setShowVisualLab(false);
  }, [card?.id]);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!card) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const focusSel =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusTimer = window.requestAnimationFrame(() => {
      const container = dialogRef.current;
      if (container && !container.contains(document.activeElement)) {
        const first = container.querySelector<HTMLElement>(focusSel);
        (first || container).focus();
      }
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(focusSel)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === dialogRef.current || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus();
      }
    };
  }, [card, onClose]);

  const cardText = card ? getCardText(card, locale) : null;
  const plainCardTitle = cardText
    ? cardText.title.replace(/\$/g, '').replace(/\\[a-zA-Z]+/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
  const catLabel = card
    ? card.category === 'axiom'
      ? t.catAxiom
      : card.category === 'catalyst'
      ? t.catCatalyst
      : card.category === 'theorem'
      ? t.catTheorem
      : t.catAuxiliary
    : '';

  const catDotCls = card
    ? card.category === 'axiom'
      ? 'bg-axiom'
      : card.category === 'catalyst'
      ? 'bg-catalyst'
      : card.category === 'theorem'
      ? 'bg-theorem'
      : 'bg-auxiliary'
    : 'bg-line-strong';

  return (
    <AnimatePresence>
      {card && cardText && (
        <motion.div
          key="discovery-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm pt-[env(safe-area-inset-top)] sm:p-4"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            key={card.id}
            role="dialog"
            aria-modal="true"
            aria-label={plainCardTitle}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 440, damping: 32 }}
            className={`w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 ${
              isNew ? 'border-success/50' : 'border-line'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Clean Textbook Header */}
            <div className="px-5 py-4 border-b border-line-subtle flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  {isNew && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-success/15 text-success border border-success/35">
                      <Sparkles className="w-3 h-3" />
                      <span>{t.newDiscovery}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                    <span className={`w-1.5 h-1.5 rounded-full ${catDotCls}`} />
                    <span>{catLabel}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">{formatChapterRef(card.chapterRef, locale)}</span>
                </div>
                <h2 className="text-lg sm:text-xl font-display font-bold text-ink leading-snug">
                  <MathText content={cardText.title} />
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle transition"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hairline-Divided Content Body */}
            <div className="flex-1 overflow-y-auto px-5 divide-y divide-line-subtle">
              {/* Chapter Unlocked Callout */}
              {(unlockedStage || allStagesCleared) && (
                <div className="py-4">
                  <div className="rounded-xl bg-brand/10 border border-brand/30 p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-brand-text inline-flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      <span>{allStagesCleared ? t.allChaptersCleared : t.chapterCleared}</span>
                    </div>
                    {unlockedStage && (
                      <>
                        <div className="text-sm font-semibold text-ink">
                          {t.nextChapterUnlocked}: {getLocalizedText(unlockedStage.label, locale)}
                        </div>
                        {unlockedStage.starterCardIds.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[11px] text-ink-muted font-medium">
                              {t.newStartersGranted}:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {unlockedStage.starterCardIds.map((sid) => {
                                const sc = cardMap[sid];
                                return (
                                  <span
                                    key={sid}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-xs bg-surface border border-line-subtle text-ink-secondary"
                                  >
                                    <MathText
                                      content={sc ? getCardText(sc, locale).title : sid}
                                    />
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Formal Statement (Hero Formula Block) */}
              {card.formulaLatex && (
                <div className="py-4 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                    {t.formalStatement}
                  </div>
                  <div className="rounded-xl bg-subtle/80 border border-line-subtle px-4 py-3 text-ink text-base sm:text-lg overflow-x-auto">
                    <MathText content={`$$${card.formulaLatex}$$`} />
                  </div>
                </div>
              )}

              {/* Why These Combine */}
              {recipe && (
                <div className="py-4 space-y-2.5">
                  <div className="text-[11px] uppercase tracking-wider font-medium text-theorem">
                    {t.whyCombine}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="px-2 py-1 rounded-lg bg-subtle border border-line-subtle text-ink font-medium">
                      <MathText
                        content={
                          cardMap[recipe.inputs[0]]
                            ? getCardText(cardMap[recipe.inputs[0]], locale).title
                            : recipe.inputs[0]
                        }
                      />
                    </span>
                    <span className="text-ink-muted font-semibold">+</span>
                    <span className="px-2 py-1 rounded-lg bg-subtle border border-line-subtle text-ink font-medium">
                      <MathText
                        content={
                          cardMap[recipe.inputs[1]]
                            ? getCardText(cardMap[recipe.inputs[1]], locale).title
                            : recipe.inputs[1]
                        }
                      />
                    </span>
                  </div>
                  <p className="text-sm sm:text-[15px] text-ink-secondary leading-relaxed">
                    <MathText content={getLocalizedText(recipe.reactionExplanation, locale)} />
                  </p>
                </div>
              )}

              {/* Mathematical Intuition */}
              <div className="py-4 space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                  {t.intuitionTitle}
                </div>
                <p className="text-sm sm:text-[15px] text-ink leading-relaxed">
                  <MathText content={cardText.intuition} />
                </p>
              </div>

              {/* Theorem Operational Quick Guide */}
              {card.operational &&
                (card.operational.whenToApply || card.operational.typicalTrap) && (
                  <div className="py-4 space-y-2">
                    {card.operational.whenToApply && (
                      <div className="rounded-xl bg-amber-950/20 border border-amber-500/30 p-3 text-xs sm:text-sm text-ink leading-relaxed">
                        <div className="text-[10px] uppercase tracking-wider font-bold text-amber-300 mb-0.5">
                          {t.flashcardOpWhenToApply || 'When to Apply'}
                        </div>
                        <MathText content={getLocalizedText(card.operational.whenToApply, locale)} />
                      </div>
                    )}
                    {card.operational.typicalTrap && (
                      <div className="rounded-xl bg-rose-950/20 border border-rose-500/30 p-3 text-xs sm:text-sm text-ink leading-relaxed">
                        <div className="text-[10px] uppercase tracking-wider font-bold text-rose-300 mb-0.5">
                          ⚠ {t.flashcardOpTypicalTrap || 'Typical Trap'}
                        </div>
                        <MathText content={getLocalizedText(card.operational.typicalTrap, locale)} />
                      </div>
                    )}
                  </div>
                )}

              {/* Lazy-Loaded Interactive Visual Lab */}
              {card.visualLabId && onCompleteVisualChallenge && (
                <div className="py-4 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowVisualLab((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-axiom/12 hover:bg-axiom/20 border border-axiom/35 text-axiom text-xs font-semibold transition"
                  >
                    <span>◈</span>
                    <span>
                      {showVisualLab
                        ? t.hideVisualLabBtn || 'Hide Visual Lab'
                        : t.openVisualLabBtn || 'Open Interactive Visual Lab'}
                    </span>
                  </button>
                  {showVisualLab && (
                    <Suspense
                      fallback={
                        <div className="py-6 text-center text-xs text-ink-muted">
                          Loading visual lab...
                        </div>
                      }
                    >
                      <VisualLabHost
                        labId={card.visualLabId}
                        completedChallenges={completedVisualChallenges ?? new Set()}
                        t={t}
                        onCompleteChallenge={onCompleteVisualChallenge}
                      />
                    </Suspense>
                  )}
                </div>
              )}

              {/* Downstream Unlocks Preview */}
              {downstreamCards.length > 0 && (
                <div className="py-4 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider font-medium text-ink-muted inline-flex items-center gap-1">
                    <ArrowDownRight className="w-3.5 h-3.5 text-axiom" />
                    <span>
                      {t.unlocksNextLabel} ({downstreamCards.length})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {downstreamCards.slice(0, 5).map(({ card: dc, unlocked }) => (
                      <span
                        key={dc.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border ${
                          unlocked
                            ? 'bg-success/10 border-success/30 text-success'
                            : 'bg-subtle border-line-subtle text-ink-muted'
                        }`}
                      >
                        {unlocked ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : (
                          <Lock className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <span>
                          <MathText content={getCardText(dc, locale).title} />
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-line-subtle flex items-center justify-between gap-2 shrink-0 bg-subtle/40">
              {onAskAi ? (
                <button
                  type="button"
                  onClick={() => onAskAi(card)}
                  className="px-3.5 py-2 rounded-xl bg-surface hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5 active:scale-95"
                >
                  <Sparkles className="w-3.5 h-3.5 text-axiom" />
                  <span>{t.askAiBtn}</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-brand text-ink-inverse text-xs sm:text-sm font-semibold hover:opacity-95 transition active:scale-95"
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
