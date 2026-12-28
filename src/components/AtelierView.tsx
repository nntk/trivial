import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  Infinity as InfinityIcon,
  Lock,
  Search,
  SlidersHorizontal,
  Trophy,
  X
} from 'lucide-react';
import type {
  ChapterStage,
  CourseData,
  Locale,
  MathCard,
  SynthesisRecipe
} from '../types';
import { MathText } from '../utils/math';
import {
  formatChapterRef,
  getCardText,
  getCategoryStyles,
  getLocalizedText,
  stripTrailingRef
} from '../utils/helpers';
import {
  type SynthesisBanner,
  SynthesisFeedbackBanner
} from './atelier/SynthesisBanner';
import { ActiveTargetBanner } from './atelier/ActiveTargetBanner';
import { TodaySessionStrip } from './coach/TodaySessionStrip';
import type { TodaySessionPlan } from '../utils/studyCoach';

export type { SynthesisBanner };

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
  onDismissBanner?: () => void;
  targetRecipe?: SynthesisRecipe | null;
  targetCard?: MathCard | null;
  targetIndex?: number;
  totalTargets?: number;
  atelierHintTier?: 0 | 1 | 2 | 3;
  atelierHintText?: string | null;
  onPrevTarget?: () => void;
  onNextTarget?: () => void;
  onAdvanceAtelierHint?: () => void;
  todayPlan?: TodaySessionPlan | null;
  onStartTodaySession?: () => void;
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
  onDismissBanner,
  targetRecipe = null,
  targetCard = null,
  targetIndex = 0,
  totalTargets = 0,
  atelierHintTier = 0,
  atelierHintText = null,
  onPrevTarget,
  onNextTarget,
  onAdvanceAtelierHint,
  todayPlan = null,
  onStartTodaySession,
  onInspectCard
}: AtelierViewProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStageId, setSelectedStageId] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'axiom' | 'catalyst' | 'theorem'>('ALL');
  const [dragOverSlot, setDragOverSlot] = useState<'A' | 'B' | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const canDrag = useMemo(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches,
    []
  );

  useEffect(() => {
    setSearchQuery('');
    setSelectedStageId('ALL');
    setSelectedCategory('ALL');
    setMobileFiltersOpen(false);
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
        c.chapterRef.toLowerCase().includes(q) ||
        formatChapterRef(c.chapterRef, locale).toLowerCase().includes(q)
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
  const nextTargetSlot: 'A' | 'B' | null = !slotA ? 'A' : !slotB ? 'B' : null;
  const bothPopulated = Boolean(slotACard && slotBCard);
  const hasTargetBanner = Boolean(
    targetRecipe && targetCard && onPrevTarget && onNextTarget && onAdvanceAtelierHint
  );
  const mobileFilterActiveCount = (selectedCategory !== 'ALL' ? 1 : 0) + (sandboxMode ? 1 : 0);

  const isDiscoveryToast = banner.kind === 'new_discovery';

  const renderInlineFeedback = (compact = false) =>
    isDiscoveryToast ? null : (
      <SynthesisFeedbackBanner
        banner={banner}
        cardMap={cardMap}
        locale={locale}
        t={t}
        compact={compact}
        onDismiss={onDismissBanner}
        onInspectCard={onInspectCard}
      />
    );

  return (
    <main className="flex-1 flex flex-col max-w-7xl w-full min-w-0 overflow-x-clip mx-auto min-h-[calc(100dvh-var(--nav-height,58px))] md:h-[calc(100dvh-var(--nav-height,58px))] md:overflow-hidden">
      {/* Floating dismissible discovery toast (works identically on desktop & mobile without layout shift) */}
      {isDiscoveryToast && (
        <SynthesisFeedbackBanner
          banner={banner}
          cardMap={cardMap}
          locale={locale}
          t={t}
          onDismiss={onDismissBanner}
          onInspectCard={onInspectCard}
        />
      )}

      {/* NON-BLOCKING FIRST-VISIT WELCOME STRIP */}
      {showWelcomeBanner && (
        <div className="shrink-0 w-full min-w-0 px-3 sm:px-5 pt-2">
          <div className="rounded-xl bg-gradient-to-r from-cyan-950/75 via-slate-900/95 to-emerald-950/70 border border-cyan-500/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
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
                  type="button"
                  onClick={onOpenGuide}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 border border-cyan-400/50 text-xs font-semibold transition"
                >
                  {t.guideOpenBtn}
                </button>
              )}
              {onStartTour && (
                <button
                  type="button"
                  onClick={onStartTour}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 text-xs font-semibold transition"
                >
                  {t.guideStartTourBtn}
                </button>
              )}
              {onDismissWelcome && (
                <button
                  type="button"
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

      {/* Compact 1-click Study Coach Launch Strip */}
      {todayPlan && onStartTodaySession && todayPlan.items.length > 0 && (
        <div className="shrink-0 w-full min-w-0 px-3 sm:px-5 pt-2">
          <TodaySessionStrip plan={todayPlan} t={t} onStartSession={onStartTodaySession} />
        </div>
      )}

      {/* MOBILE Active Target Banner (desktop renders it inside the 2-column hero row below) */}
      {hasTargetBanner && (
        <div className="md:hidden shrink-0 w-full min-w-0 px-3 pt-2">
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
        </div>
      )}

      {/* DESKTOP STICKY HERO BAND: Side-by-side Active Target + Slot A/B Workbench */}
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
          {hasTargetBanner && (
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

            {renderInlineFeedback(false)}
          </div>
        </div>
      </section>

      {/* SCROLLABLE GRIMOIRE / CARD DECK */}
      <section className="flex-1 w-full min-w-0 overflow-x-clip md:overflow-y-auto px-3 sm:px-5 py-2.5 sm:py-3 space-y-3">
        <div className="space-y-2 min-w-0">
          {/* Mobile library counter row (replaces redundant course title) */}
          <div className="flex md:hidden items-center justify-between gap-2 text-xs text-ink-secondary">
            <span className="font-semibold text-ink">
              {t.cardLibraryLabel || 'Card Library'}
            </span>
            <span className="font-mono font-semibold text-success shrink-0">
              {unlockedCollectible}/{totalCollectible}
            </span>
          </div>

          {/* Search + Filters (Mobile collapses category/mode behind Filter toggle) */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-9 pr-7 py-1.5 rounded-xl bg-surface border border-line-subtle text-base sm:text-xs text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
              />
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.close}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((o) => !o)}
              aria-expanded={mobileFiltersOpen}
              className={`md:hidden shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition ${
                mobileFiltersOpen || mobileFilterActiveCount > 0
                  ? 'bg-elevated text-ink border-line-strong'
                  : 'bg-surface text-ink-secondary border-line-subtle'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t.filtersBtn || 'Filter'}</span>
              {mobileFilterActiveCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-brand" />
              )}
            </button>

            {/* Desktop Inline Category Tabs + Divider + Mode Switch */}
            <div className="hidden md:flex items-center gap-1.5 shrink-0 min-w-0">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'ALL', label: t.allCategories },
                    { id: 'axiom', label: t.catAxiom },
                    { id: 'catalyst', label: t.catCatalyst },
                    { id: 'theorem', label: t.catTheorem }
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                      selectedCategory === cat.id
                        ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                        : 'bg-surface text-ink-secondary border-line-subtle hover:text-ink'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <span className="w-px h-6 bg-line-subtle mx-1 shrink-0" aria-hidden="true" />

              <div className="inline-flex rounded-lg bg-subtle p-0.5 border border-line-subtle shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleSandboxMode(false)}
                  className={`px-2 py-1 rounded-md text-xs font-medium transition inline-flex items-center gap-1 ${
                    !sandboxMode
                      ? 'bg-elevated text-ink font-semibold shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>{t.campaignMode}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSandboxMode(true)}
                  className={`px-2 py-1 rounded-md text-xs font-medium transition inline-flex items-center gap-1 ${
                    sandboxMode
                      ? 'bg-elevated text-ink font-semibold shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <InfinityIcon className="w-3 h-3" />
                  <span>{t.freeMode}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Expandable Filter Sheet */}
          {mobileFiltersOpen && (
            <div className="md:hidden rounded-xl bg-surface border border-line p-3 space-y-2.5 animate-pop">
              <div className="flex items-center justify-between text-xs font-semibold text-ink">
                <span>{t.filtersSheetTitle || 'Filters & Mode'}</span>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label={t.close}
                  className="p-1 rounded-md text-ink-muted hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', label: t.allCategories },
                    { id: 'axiom', label: t.catAxiom },
                    { id: 'catalyst', label: t.catCatalyst },
                    { id: 'theorem', label: t.catTheorem }
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                      selectedCategory === cat.id
                        ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                        : 'bg-subtle text-ink-secondary border-line-subtle'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1 border border-line-subtle">
                <button
                  type="button"
                  onClick={() => onToggleSandboxMode(false)}
                  className={`py-1.5 rounded-md text-xs font-medium transition inline-flex items-center justify-center gap-1.5 ${
                    !sandboxMode
                      ? 'bg-elevated text-ink font-semibold shadow-sm'
                      : 'text-ink-muted'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{t.campaignMode}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSandboxMode(true)}
                  className={`py-1.5 rounded-md text-xs font-medium transition inline-flex items-center justify-center gap-1.5 ${
                    sandboxMode
                      ? 'bg-elevated text-ink font-semibold shadow-sm'
                      : 'text-ink-muted'
                  }`}
                >
                  <InfinityIcon className="w-3.5 h-3.5" />
                  <span>{t.freeMode}</span>
                </button>
              </div>
            </div>
          )}

          {/* Chapter Progression Rail with Right-Edge Overflow Fade Mask */}
          <div className="relative min-w-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-8">
              <button
                type="button"
                onClick={() => setSelectedStageId('ALL')}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                  selectedStageId === 'ALL'
                    ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                    : 'bg-surface text-ink-secondary border-line-subtle hover:text-ink'
                }`}
              >
                {sandboxMode ? t.allChapters : t.allUnlockedChapters}
              </button>
              {course.chapterStages.map((stage, idx) => {
                const doneCount = stage.theoremIds.filter((tid) => unlockedSet.has(tid)).length;
                const totalCount = stage.theoremIds.length;
                const isCleared = doneCount === totalCount;
                const isUnlockedStage =
                  sandboxMode || idx <= highestUnlockedStageIndex || doneCount > 0;
                const isActiveStage =
                  !sandboxMode && !allChaptersCleared && idx === activeStageIndex;
                const isSelected = selectedStageId === stage.id;

                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={!isUnlockedStage}
                    onClick={() => setSelectedStageId(stage.id)}
                    title={
                      !isUnlockedStage
                        ? t.chapterLockedHint
                        : `${getLocalizedText(stage.label, locale)}${
                            isActiveStage ? ` (${t.activeChapterGoal})` : ''
                          }`
                    }
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                      !isUnlockedStage
                        ? 'bg-subtle/60 text-ink-secondary/75 border-line cursor-not-allowed'
                        : isSelected
                        ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                        : isCleared
                        ? 'bg-success/10 text-success border-success/35 hover:border-success/55'
                        : isActiveStage
                        ? 'bg-brand/12 text-brand-text border-brand/40 hover:border-brand/60'
                        : 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
                    }`}
                  >
                    {!isUnlockedStage ? (
                      <Lock className="w-3 h-3 shrink-0" />
                    ) : isCleared ? (
                      <Check className="w-3 h-3 shrink-0" />
                    ) : null}
                    <span>{getLocalizedText(stage.shortTitle, locale)}</span>
                    <span className="text-[11px] font-mono opacity-85">
                      {doneCount}/{totalCount}
                    </span>
                  </button>
                );
              })}
              {allChaptersCleared && (
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-success">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{t.allChaptersCleared}</span>
                </span>
              )}
            </div>
            {/* Right-edge scroll affordance fade mask */}
            <div
              className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[rgb(var(--bg-canvas))] to-transparent"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Grouped Card Grid */}
        {groupedCards.length === 0 ? (
          <div className="text-center py-10 text-sm text-ink-secondary">{t.noMatches}</div>
        ) : (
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
                        onDragStart={canDrag ? (e) => e.dataTransfer.setData('text/plain', card.id) : undefined}
                        className={`math-card relative rounded-xl border p-3 sm:p-3.5 select-none flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0 transition-shadow ${styles.bg} ${styles.border} ${
                          isHinted ? 'hint-glow' : isRecentlyUnlocked ? 'new-card-shimmer' : ''
                        } ${inSlot ? 'ring-2 ring-amber-400' : 'hover:shadow-md'}`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded border ${styles.badge} truncate`}>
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
                              title={t.inspectBtn}
                              aria-label={t.inspectBtn}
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
        )}
      </section>

      {/* MOBILE THUMB-FRIENDLY FLOATING SYNTHESIS DOCK */}
      <div
        data-tour="atelier-workbench-mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-slate-700/90 shadow-[0_-6px_16px_rgba(0,0,0,0.5)] pt-2.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {renderInlineFeedback(true)}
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
                <span className="font-normal text-slate-300 italic">
                  {t.tapToPlace || 'Tap a card'}
                </span>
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
                <span className="font-normal text-slate-300 italic">
                  {t.tapToPlace || 'Tap a card'}
                </span>
              )}
            </div>
          </button>
        </div>
      </div>
    </main>
  );
}
