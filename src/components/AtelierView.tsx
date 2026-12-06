import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  ChapterStage,
  CourseData,
  Locale,
  MathCard,
  NearMissCounterexample,
  SynthesisRecipe
} from '../types';
import { MathText } from '../utils/math';
import { getCardText, getCategoryStyles, getLocalizedText } from '../utils/helpers';

export type SynthesisBanner =
  | { kind: 'idle' }
  | {
      kind: 'new_discovery';
      cardId: string;
      recipe: SynthesisRecipe;
      unlockedStage?: ChapterStage | null;
      allStagesCleared?: boolean;
      key: number;
    }
  | { kind: 'already_known'; cardId: string; recipe: SynthesisRecipe; key: number }
  | { kind: 'chapter_locked_recipe'; stage: ChapterStage; key: number }
  | { kind: 'near_miss'; nearMiss: NearMissCounterexample; key: number }
  | { kind: 'no_reaction'; key: number }
  | { kind: 'self_combine'; key: number }
  | { kind: 'hint'; message: string; key: number };

export interface AtelierViewProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  recipeByOutput: Record<string, SynthesisRecipe>;
  unlockedSet: Set<string>;
  unlockedCollectible: number;
  totalCollectible: number;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
  activeStageIndex: number;
  allChaptersCleared: boolean;
  locale: Locale;
  t: Record<string, string>;
  slotA: string | null;
  slotB: string | null;
  synthFx: 'idle' | 'success' | 'fizzle';
  banner: SynthesisBanner;
  hintCardId: string | null;
  recentlyUnlockedIds: string[];
  resetFiltersNonce: number;
  onPlaceInSlot: (cardId: string, preferred?: 'A' | 'B') => void;
  onClearSlotA: () => void;
  onClearSlotB: () => void;
  onClearBothSlots: () => void;
  onToggleSandboxMode: (nextSandbox: boolean) => void;
  showWelcomeBanner?: boolean;
  onOpenGuide?: () => void;
  onStartTour?: () => void;
  onDismissWelcome?: () => void;
  onInspectCard: (params: {
    cardId: string;
    recipe: SynthesisRecipe | null;
    isNew: boolean;
    unlockedStage?: ChapterStage | null;
    allStagesCleared?: boolean;
  }) => void;
}

export function AtelierView({
  course,
  cardMap,
  recipeByOutput,
  unlockedSet,
  unlockedCollectible,
  totalCollectible,
  sandboxMode,
  highestUnlockedStageIndex,
  activeStageIndex,
  allChaptersCleared,
  locale,
  t,
  slotA,
  slotB,
  synthFx,
  banner,
  hintCardId,
  recentlyUnlockedIds,
  resetFiltersNonce,
  onPlaceInSlot,
  onClearSlotA,
  onClearSlotB,
  onClearBothSlots,
  onToggleSandboxMode,
  showWelcomeBanner,
  onOpenGuide,
  onStartTour,
  onDismissWelcome,
  onInspectCard
}: AtelierViewProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStageId, setSelectedStageId] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'axiom' | 'catalyst' | 'theorem'>('ALL');
  const [dragOverSlot, setDragOverSlot] = useState<'A' | 'B' | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const canDrag = useMemo(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches,
    []
  );

  useEffect(() => {
    setSearchQuery('');
    setSelectedStageId('ALL');
    setSelectedCategory('ALL');
  }, [course.courseId, resetFiltersNonce]);

  // '/' focuses the Atelier search input directly without stealing focus from open dialogs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === '/' && !isTyping && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const recentlyUnlockedSet = useMemo(() => new Set(recentlyUnlockedIds), [recentlyUnlockedIds]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const selectedStage =
      selectedStageId === 'ALL'
        ? null
        : course.chapterStages.find((s) => s.id === selectedStageId) || null;
    return course.cards.filter((c) => {
      if (c.category === 'auxiliary') return false;
      if (!unlockedSet.has(c.id)) return false;
      if (selectedCategory !== 'ALL' && c.category !== selectedCategory) return false;
      if (selectedStage) {
        const matchesStage =
          selectedStage.starterCardIds.includes(c.id) ||
          selectedStage.theoremIds.includes(c.id);
        if (!matchesStage) return false;
      }
      if (!q) return true;
      const txt = getCardText(c, locale);
      return (
        txt.title.toLowerCase().includes(q) ||
        txt.shortDesc.toLowerCase().includes(q) ||
        c.chapterRef.toLowerCase().includes(q)
      );
    });
  }, [course.cards, course.chapterStages, unlockedSet, selectedCategory, selectedStageId, searchQuery, locale]);

  const groupedCards = useMemo(() => {
    return [
      {
        key: 'axiom',
        title: t.catAxiom,
        icon: '◆',
        color: 'text-sky-300',
        items: filteredCards.filter((c) => c.category === 'axiom')
      },
      {
        key: 'catalyst',
        title: t.catCatalyst,
        icon: '✦',
        color: 'text-amber-300',
        items: filteredCards.filter((c) => c.category === 'catalyst')
      },
      {
        key: 'theorem',
        title: t.catTheorem,
        icon: '★',
        color: 'text-emerald-300',
        items: filteredCards.filter((c) => c.category === 'theorem')
      }
    ].filter((g) => g.items.length > 0);
  }, [filteredCards, t]);

  const slotACard = slotA ? cardMap[slotA] : null;
  const slotBCard = slotB ? cardMap[slotB] : null;

  const renderFeedbackBanner = (compact = false) => {
    const pad = compact ? 'px-3 py-2' : 'px-3.5 py-2.5';
    const margin = compact ? 'mb-2' : 'mt-2.5';
    if (banner.kind === 'new_discovery' && cardMap[banner.cardId]) {
      return (
        <div
          key={banner.key}
          className={`animate-pop ${margin} rounded-xl bg-emerald-950/75 border border-emerald-400/65 ${pad} flex items-center justify-between gap-3`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              ✨ {t.newDiscovery}
            </div>
            <div className="text-sm sm:text-base font-bold text-white truncate">
              <MathText content={getCardText(cardMap[banner.cardId], locale).title} />
            </div>
            {banner.unlockedStage && (
              <div className="text-xs font-semibold text-amber-200">
                🎉 {t.chapterCleared} → {getLocalizedText(banner.unlockedStage.shortTitle, locale)}
              </div>
            )}
            {banner.allStagesCleared && (
              <div className="text-xs font-semibold text-amber-200">
                🏆 {t.allChaptersCleared}
              </div>
            )}
          </div>
          <button
            onClick={() =>
              onInspectCard({
                cardId: banner.cardId,
                recipe: banner.recipe,
                isNew: true,
                unlockedStage: banner.unlockedStage,
                allStagesCleared: banner.allStagesCleared
              })
            }
            className="shrink-0 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
          >
            {t.inspectBtn}
          </button>
        </div>
      );
    }
    if (banner.kind === 'chapter_locked_recipe') {
      return (
        <div
          key={banner.key}
          className={`animate-shake ${margin} rounded-xl bg-amber-950/60 border border-amber-400/60 ${pad} text-xs sm:text-sm text-amber-100`}
        >
          <span className="font-bold text-amber-300">
            🔒 {t.chapterLockedRecipeTitle} ({getLocalizedText(banner.stage.shortTitle, locale)}):{' '}
          </span>
          <span>{t.chapterLockedRecipeBody}</span>
        </div>
      );
    }
    if (banner.kind === 'already_known' && cardMap[banner.cardId]) {
      return (
        <div
          key={banner.key}
          className={`animate-pop ${margin} rounded-xl bg-sky-950/65 border border-sky-400/55 ${pad} flex items-center justify-between gap-3`}
        >
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
              ✓ {t.alreadyKnown}
            </div>
            <div className="text-sm font-bold text-white truncate">
              <MathText content={getCardText(cardMap[banner.cardId], locale).title} />
            </div>
          </div>
          <button
            onClick={() =>
              onInspectCard({ cardId: banner.cardId, recipe: banner.recipe, isNew: false })
            }
            className="shrink-0 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold transition"
          >
            {t.inspectBtn}
          </button>
        </div>
      );
    }
    if (banner.kind === 'near_miss') {
      return (
        <div
          key={banner.key}
          className={`animate-shake ${margin} rounded-xl bg-rose-950/75 border border-rose-400/65 ${pad} space-y-1.5 max-h-36 overflow-y-auto`}
        >
          <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
            ⚡ {t.reactionFizzled}
          </div>
          <p className="text-xs sm:text-sm text-rose-50 leading-relaxed">
            <MathText content={getLocalizedText(banner.nearMiss.explanation, locale)} />
          </p>
          {banner.nearMiss.counterexampleLatex && (
            <div className="rounded-lg bg-slate-950/90 border border-rose-400/35 px-2.5 py-1.5 text-sm text-rose-100 overflow-x-auto">
              <MathText content={`$${banner.nearMiss.counterexampleLatex}$`} />
            </div>
          )}
        </div>
      );
    }
    if (banner.kind === 'no_reaction') {
      return (
        <div
          key={banner.key}
          className={`animate-shake ${margin} rounded-xl bg-rose-950/55 border border-rose-400/50 ${pad} text-xs sm:text-sm text-rose-100`}
        >
          <span className="font-bold text-rose-300">✕ {t.noReaction}: </span>
          <span>{t.noReactionDetail}</span>
        </div>
      );
    }
    if (banner.kind === 'self_combine') {
      return (
        <div
          key={banner.key}
          className={`animate-shake ${margin} rounded-xl bg-rose-950/55 border border-rose-400/50 ${pad} text-xs sm:text-sm text-rose-100`}
        >
          {t.selfCombineError}
        </div>
      );
    }
    if (banner.kind === 'hint') {
      return (
        <div
          key={banner.key}
          className={`animate-pop ${margin} rounded-xl bg-amber-950/55 border border-amber-400/55 ${pad} text-xs sm:text-sm text-amber-100`}
        >
          💡 {banner.message}
        </div>
      );
    }
    return null;
  };

  return (
    <main className="flex-1 flex flex-col max-w-7xl w-full mx-auto min-h-[calc(100dvh-var(--nav-height,58px))] md:h-[calc(100dvh-var(--nav-height,58px))] md:overflow-hidden">
      {/* NON-BLOCKING FIRST-VISIT WELCOME STRIP */}
      {showWelcomeBanner && (
        <div className="shrink-0 px-3 sm:px-5 pt-2.5">
          <div className="rounded-xl bg-gradient-to-r from-cyan-950/75 via-slate-900/95 to-emerald-950/70 border border-cyan-500/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold uppercase tracking-wider shrink-0">
                {t.guideWelcomeBadge}
              </span>
              <p className="text-xs sm:text-sm text-slate-200 leading-snug">
                <span className="font-semibold text-white">{t.guideWelcomeTitle}</span>{' '}
                <span className="text-slate-300 hidden sm:inline">{t.guideWelcomeBody}</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenGuide && (
                <button
                  onClick={onOpenGuide}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 border border-cyan-400/50 text-xs font-semibold transition"
                >
                  {t.guideOpenBtn}
                </button>
              )}
              {onStartTour && (
                <button
                  onClick={onStartTour}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 text-xs font-semibold transition"
                >
                  {t.guideStartTourBtn}
                </button>
              )}
              {onDismissWelcome && (
                <button
                  onClick={onDismissWelcome}
                  className="px-1.5 py-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 text-xs transition"
                  aria-label={t.close}
                  title={t.close}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DESKTOP STICKY SYNTHESIS CHAMBER (hidden on small mobile; mobile uses fixed bottom dock) */}
      <section
        data-tour="atelier-workbench"
        className="hidden md:block shrink-0 max-h-[38vh] overflow-y-auto px-5 pt-3.5 pb-3.5 border-b border-slate-800/90 bg-slate-950/80 backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <p className="text-xs sm:text-sm text-slate-300 truncate">
            <span className="font-semibold text-white">{getLocalizedText(course.title, locale)}</span>
            <span> — {getLocalizedText(course.subtitle, locale)}</span>
          </p>
        </div>

        {/* Slot A + Energy Orb + Slot B */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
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
            className={`min-h-[82px] rounded-xl border-2 border-dashed p-3 flex flex-col justify-center cursor-pointer transition ${
              dragOverSlot === 'A'
                ? 'border-amber-400 bg-amber-500/15 scale-[1.01]'
                : slotACard
                ? 'border-amber-400/80 bg-slate-900/95 shadow-lg shadow-amber-500/10'
                : 'border-slate-600/90 bg-slate-900/60 hover:border-slate-400'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-300 mb-0.5">
              <span className="font-bold text-amber-300">{t.slotA}</span>
              {slotACard && <span>{t.tapToClear}</span>}
            </div>
            <AnimatePresence mode="wait">
              {slotACard ? (
                <motion.div
                  key={slotACard.id}
                  initial={{ opacity: 0, scale: 0.9, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  className="text-sm sm:text-base font-bold text-white leading-snug"
                >
                  <MathText content={getCardText(slotACard, locale).title} />
                </motion.div>
              ) : (
                <motion.div
                  key="empty-a"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-xs sm:text-sm text-slate-300/80 italic"
                >
                  {t.tapOrDrop}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex flex-col items-center justify-center gap-1 px-1">
            <motion.span
              animate={
                synthFx === 'success'
                  ? { scale: [1, 1.45, 1], rotate: [0, 90, 0] }
                  : synthFx === 'fizzle'
                  ? { x: [0, -5, 5, -3, 0] }
                  : slotACard && !slotBCard
                  ? { scale: [1, 1.12, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.35 }}
              className={`w-9 h-9 rounded-full border font-bold flex items-center justify-center text-lg transition-colors ${
                synthFx === 'success'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.7)]'
                  : synthFx === 'fizzle'
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.5)]'
                  : slotACard
                  ? 'bg-amber-500/20 border-amber-400/75 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                  : 'bg-slate-900 border-slate-600 text-amber-400'
              }`}
            >
              +
            </motion.span>
            {(slotA || slotB) && (
              <button
                onClick={onClearBothSlots}
                className="text-xs text-slate-300 hover:text-white underline"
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
            className={`min-h-[82px] rounded-xl border-2 border-dashed p-3 flex flex-col justify-center cursor-pointer transition ${
              dragOverSlot === 'B'
                ? 'border-emerald-400 bg-emerald-500/15 scale-[1.01]'
                : slotBCard
                ? 'border-emerald-400/80 bg-slate-900/95 shadow-lg shadow-emerald-500/10'
                : slotACard
                ? 'slot-invite bg-slate-900/70 hover:border-emerald-400'
                : 'border-slate-600/90 bg-slate-900/60 hover:border-slate-400'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-300 mb-0.5">
              <span className="font-bold text-emerald-300">{t.slotB}</span>
              {slotBCard && <span>{t.tapToClear}</span>}
            </div>
            <AnimatePresence mode="wait">
              {slotBCard ? (
                <motion.div
                  key={slotBCard.id}
                  initial={{ opacity: 0, scale: 0.9, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  className="text-sm sm:text-base font-bold text-white leading-snug"
                >
                  <MathText content={getCardText(slotBCard, locale).title} />
                </motion.div>
              ) : (
                <motion.div
                  key="empty-b"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-xs sm:text-sm text-slate-300/80 italic"
                >
                  {t.tapOrDrop}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {renderFeedbackBanner(false)}
      </section>

      {/* SCROLLABLE GRIMOIRE / CARD DECK */}
      <section className="flex-1 md:overflow-y-auto px-3 sm:px-5 py-3 space-y-4">
        <div className="space-y-2.5">
          <div className="flex md:hidden items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-semibold text-white truncate">
              {getLocalizedText(course.title, locale)}
            </span>
            <span className="font-mono font-bold text-emerald-300 shrink-0">
              {unlockedCollectible}/{totalCollectible}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900/95 border border-slate-700 text-base sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                ⌕
              </span>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'ALL', label: t.allCategories },
                  { id: 'axiom', label: `◆ ${t.catAxiom}` },
                  { id: 'catalyst', label: `✦ ${t.catCatalyst}` },
                  { id: 'theorem', label: `★ ${t.catTheorem}` }
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                    selectedCategory === cat.id
                      ? 'bg-slate-800 text-amber-300 border-amber-400/50'
                      : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chapter Progression Rail + Mode Switcher */}
          <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs min-w-0">
                {allChaptersCleared ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                    <span>🏆</span>
                    <span>{t.allChaptersCleared}</span>
                  </span>
                ) : (
                  (() => {
                    const curStage = course.chapterStages[activeStageIndex];
                    const curDone = curStage
                      ? curStage.theoremIds.filter((tid) => unlockedSet.has(tid)).length
                      : 0;
                    const curTotal = curStage ? curStage.theoremIds.length : 0;
                    return (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[11px] uppercase tracking-wider font-bold text-amber-300 shrink-0">
                          📖 {t.activeChapterGoal}:
                        </span>
                        <span className="text-slate-100 font-semibold truncate">
                          {curStage ? getLocalizedText(curStage.label, locale) : ''}
                        </span>
                        <span className="shrink-0 text-[11px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-400/30">
                          {curDone}/{curTotal} {t.theoremsShort}
                        </span>
                      </div>
                    );
                  })()
                )}
              </div>

              <div className="inline-flex rounded-lg bg-slate-950/90 p-0.5 border border-slate-800 shrink-0">
                <button
                  onClick={() => onToggleSandboxMode(false)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                    !sandboxMode
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  📖 {t.campaignMode}
                </button>
                <button
                  onClick={() => onToggleSandboxMode(true)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                    sandboxMode
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ∞ {t.freeMode}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                onClick={() => setSelectedStageId('ALL')}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  selectedStageId === 'ALL'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/55'
                    : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:text-white'
                }`}
              >
                {sandboxMode ? t.allChapters : t.allUnlockedChapters}
              </button>
              {course.chapterStages.map((stage, idx) => {
                const doneCount = stage.theoremIds.filter((tid) => unlockedSet.has(tid)).length;
                const totalCount = stage.theoremIds.length;
                const isCleared = doneCount === totalCount;
                const isUnlockedStage = sandboxMode || idx <= highestUnlockedStageIndex || doneCount > 0;
                const isActiveStage = !sandboxMode && !allChaptersCleared && idx === activeStageIndex;
                const isSelected = selectedStageId === stage.id;

                return (
                  <button
                    key={stage.id}
                    disabled={!isUnlockedStage}
                    onClick={() => setSelectedStageId(stage.id)}
                    title={!isUnlockedStage ? t.chapterLockedHint : getLocalizedText(stage.label, locale)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                      !isUnlockedStage
                        ? 'bg-slate-950/40 text-slate-600 border-slate-800/70 cursor-not-allowed'
                        : isSelected
                        ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/70 shadow-sm'
                        : isCleared
                        ? 'bg-emerald-950/35 text-emerald-300 border-emerald-500/35 hover:border-emerald-400/60'
                        : isActiveStage
                        ? 'bg-amber-950/40 text-amber-200 border-amber-400/55 hover:border-amber-300'
                        : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <span>{!isUnlockedStage ? '🔒' : isCleared ? '✓' : isActiveStage ? '▶' : '•'}</span>
                    <span>{getLocalizedText(stage.shortTitle, locale)}</span>
                    <span
                      className={`text-[10px] font-mono px-1 rounded ${
                        !isUnlockedStage
                          ? 'bg-slate-900 text-slate-600'
                          : isCleared
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {doneCount}/{totalCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Grouped Card Grid */}
        {groupedCards.length === 0 ? (
          <div className="text-center py-10 text-sm text-slate-300">{t.noMatches}</div>
        ) : (
          <div className="space-y-5 pb-64 md:pb-8">
            {groupedCards.map((group) => (
              <div key={group.key} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <h3 className={`text-xs sm:text-sm uppercase tracking-wider font-bold ${group.color}`}>
                    {group.icon} {group.title}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">({group.items.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {group.items.map((card) => {
                    const styles = getCategoryStyles(card.category);
                    const inSlot = slotA === card.id ? 'A' : slotB === card.id ? 'B' : null;
                    const isHinted = hintCardId === card.id;
                    const isRecentlyUnlocked = recentlyUnlockedSet.has(card.id);
                    return (
                      <div
                        key={card.id}
                        role="button"
                        tabIndex={0}
                        draggable={canDrag}
                        onDragStart={canDrag ? (e) => e.dataTransfer.setData('text/plain', card.id) : undefined}
                        onClick={() => onPlaceInSlot(card.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onPlaceInSlot(card.id);
                          }
                        }}
                        className={`math-card relative cursor-pointer rounded-xl border p-3.5 select-none flex flex-col justify-between gap-2 ${styles.bg} ${styles.border} ${
                          isHinted ? 'hint-glow' : isRecentlyUnlocked ? 'new-card-shimmer' : ''
                        } ${inSlot ? 'ring-2 ring-amber-400' : ''}`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5 mb-2">
                            <div className="flex items-center gap-1.5">
                              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${styles.badge}`}>
                                <span>{styles.icon}</span>
                                <span>{card.chapterRef}</span>
                              </span>
                              {isRecentlyUnlocked && (
                                <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/50">
                                  {t.newBadge}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {inSlot && (
                                <span className="text-xs font-black px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                                  {inSlot}
                                </span>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspectCard({
                                    cardId: card.id,
                                    recipe: recipeByOutput[card.id] || null,
                                    isNew: false
                                  });
                                }}
                                className="w-8 h-8 md:w-7 md:h-7 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center transition border border-slate-700/80"
                                title={t.inspectBtn}
                                aria-label={t.inspectBtn}
                              >
                                i
                              </button>
                            </div>
                          </div>
                          <div className="text-[15px] sm:text-base font-bold text-white leading-snug">
                            <MathText content={getCardText(card, locale).title} />
                          </div>
                          <p className="mt-1.5 text-sm text-slate-200/95 leading-relaxed">
                            <MathText content={getCardText(card, locale).shortDesc} />
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MOBILE THUMB-FRIENDLY FLOATING SYNTHESIS DOCK */}
      <div
        data-tour="atelier-workbench-mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950 border-t border-slate-700/90 shadow-[0_-6px_16px_rgba(0,0,0,0.5)] pt-2.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {renderFeedbackBanner(true)}
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
          <button
            type="button"
            onClick={() => slotA && onClearSlotA()}
            className={`min-h-[54px] text-left rounded-xl border-2 border-dashed px-2.5 py-2 flex flex-col justify-center transition active:scale-[0.98] ${
              slotACard
                ? 'border-amber-400/85 bg-slate-900 shadow-md shadow-amber-500/15'
                : 'border-slate-600 bg-slate-900/70'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider mb-0.5">
              <span className="font-bold text-amber-300">{t.slotA}</span>
              {slotACard && <span className="text-slate-300">✕</span>}
            </div>
            <div className="text-xs font-bold text-white leading-snug line-clamp-2">
              {slotACard ? (
                <MathText content={getCardText(slotACard, locale).title} />
              ) : (
                <span className="font-normal text-slate-300/80 italic">{t.tapOrDrop}</span>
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
              className={`w-8 h-8 rounded-full border font-bold flex items-center justify-center text-base ${
                synthFx === 'success'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : synthFx === 'fizzle'
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                  : slotACard
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-slate-900 border-slate-600 text-amber-400'
              }`}
            >
              +
            </motion.span>
            {(slotA || slotB) && (
              <button
                type="button"
                onClick={onClearBothSlots}
                className="text-[10px] font-semibold text-slate-300 underline"
              >
                {t.clearSlots}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => slotB && onClearSlotB()}
            className={`min-h-[54px] text-left rounded-xl border-2 border-dashed px-2.5 py-2 flex flex-col justify-center transition active:scale-[0.98] ${
              slotBCard
                ? 'border-emerald-400/85 bg-slate-900 shadow-md shadow-emerald-500/15'
                : slotACard
                ? 'slot-invite bg-slate-900/80'
                : 'border-slate-600 bg-slate-900/70'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider mb-0.5">
              <span className="font-bold text-emerald-300">{t.slotB}</span>
              {slotBCard && <span className="text-slate-300">✕</span>}
            </div>
            <div className="text-xs font-bold text-white leading-snug line-clamp-2">
              {slotBCard ? (
                <MathText content={getCardText(slotBCard, locale).title} />
              ) : (
                <span className="font-normal text-slate-300/80 italic">{t.tapOrDrop}</span>
              )}
            </div>
          </button>
        </div>
      </div>
    </main>
  );
}
