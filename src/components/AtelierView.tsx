import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtelierActiveFilterChips,
  type AtelierCategoryFilter,
  AtelierSearchPanel
} from './atelier/AtelierSearchPanel';
import {
  AtelierCardDeck,
  AtelierDesktopWorkbench,
  AtelierMobileDock
} from './atelier/AtelierWorkbench';
import type { ChapterStage, CourseData, Locale, MathCard, SynthesisRecipe } from '../types';
import { formatChapterRef, getCardText, getLocalizedText } from '../utils/helpers';
import { type SynthesisBanner, SynthesisFeedbackBanner } from './atelier/SynthesisBanner';
import { ActiveTargetBanner } from './atelier/ActiveTargetBanner';
import { TodaySessionStrip } from './coach/TodaySessionStrip';
import type { TodaySessionPlan } from '../utils/studyCoach';
import type { UiTextMap } from '../i18n';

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
  t: UiTextMap;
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
  searchOpen: boolean;
  onSetSearchOpen: (open: boolean) => void;
  onActiveFilterCountChange?: (count: number) => void;
  onOpenSettings?: () => void;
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
  searchOpen,
  onSetSearchOpen,
  onActiveFilterCountChange,
  onOpenSettings,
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
  const [selectedCategory, setSelectedCategory] = useState<AtelierCategoryFilter>('ALL');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const canDrag = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches,
    []
  );

  useEffect(() => {
    setSearchQuery('');
    setSelectedStageId('ALL');
    setSelectedCategory('ALL');
  }, [course.courseId, resetFiltersNonce]);

  useEffect(() => {
    if (!searchOpen) return;
    const id = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '/' && !isTyping && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        onSetSearchOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSetSearchOpen]);

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedCategory !== 'ALL' ? 1 : 0) +
    (selectedStageId !== 'ALL' ? 1 : 0);

  useEffect(() => {
    onActiveFilterCountChange?.(activeFilterCount);
  }, [activeFilterCount, onActiveFilterCountChange]);

  const clearAtelierFilters = () => {
    setSearchQuery('');
    setSelectedCategory('ALL');
    setSelectedStageId('ALL');
  };

  const selectedStageLabel = useMemo(() => {
    if (selectedStageId === 'ALL') return null;
    const st = course.chapterStages.find((s) => s.id === selectedStageId);
    return st ? getLocalizedText(st.shortTitle, locale) : null;
  }, [course.chapterStages, selectedStageId, locale]);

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
        if (!selectedStage.starterCardIds.includes(c.id) && !selectedStage.theoremIds.includes(c.id)) {
          return false;
        }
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

  const groupedCards = useMemo(
    () =>
      [
        { key: 'axiom', title: t.catAxiom, icon: '◆', color: 'text-sky-300', items: filteredCards.filter((c) => c.category === 'axiom') },
        { key: 'catalyst', title: t.catCatalyst, icon: '✦', color: 'text-amber-300', items: filteredCards.filter((c) => c.category === 'catalyst') },
        { key: 'theorem', title: t.catTheorem, icon: '★', color: 'text-emerald-300', items: filteredCards.filter((c) => c.category === 'theorem') }
      ].filter((g) => g.items.length > 0),
    [filteredCards, t]
  );

  const slotACard = slotA ? cardMap[slotA] : null;
  const slotBCard = slotB ? cardMap[slotB] : null;
  const hasTargetBanner = Boolean(
    targetRecipe && targetCard && onPrevTarget && onNextTarget && onAdvanceAtelierHint
  );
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

      {searchOpen && (
        <AtelierSearchPanel
          inputRef={searchInputRef}
          searchQuery={searchQuery}
          selectedCategory={selectedCategory}
          selectedStageId={selectedStageId}
          stages={course.chapterStages}
          unlockedSet={unlockedSet}
          unlockedCollectible={unlockedCollectible}
          totalCollectible={totalCollectible}
          sandboxMode={sandboxMode}
          highestUnlockedStageIndex={highestUnlockedStageIndex}
          activeStageIndex={activeStageIndex}
          allChaptersCleared={allChaptersCleared}
          activeFilterCount={activeFilterCount}
          locale={locale}
          t={t}
          onSearchChange={setSearchQuery}
          onSelectCategory={setSelectedCategory}
          onSelectStage={setSelectedStageId}
          onClearAll={clearAtelierFilters}
          onClose={() => onSetSearchOpen(false)}
          onOpenSettings={onOpenSettings}
        />
      )}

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

      {todayPlan && onStartTodaySession && todayPlan.items.length > 0 && (
        <div className="shrink-0 w-full min-w-0 px-3 sm:px-5 pt-2">
          <TodaySessionStrip plan={todayPlan} t={t} onStartSession={onStartTodaySession} />
        </div>
      )}

      {hasTargetBanner && (
        <div className="md:hidden shrink-0 w-full min-w-0 px-3 pt-2">
          <ActiveTargetBanner
            targetRecipe={targetRecipe!}
            targetCard={targetCard!}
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

      <AtelierDesktopWorkbench
        hasTargetBanner={hasTargetBanner}
        targetRecipe={targetRecipe}
        targetCard={targetCard}
        targetIndex={targetIndex}
        totalTargets={totalTargets}
        atelierHintTier={atelierHintTier}
        atelierHintText={atelierHintText}
        onPrevTarget={onPrevTarget}
        onNextTarget={onNextTarget}
        onAdvanceAtelierHint={onAdvanceAtelierHint}
        slotA={slotA}
        slotB={slotB}
        slotACard={slotACard}
        slotBCard={slotBCard}
        unlockedSet={unlockedSet}
        synthFx={synthFx}
        locale={locale}
        t={t}
        onPlaceInSlot={onPlaceInSlot}
        onClearSlotA={onClearSlotA}
        onClearSlotB={onClearSlotB}
        onClearBothSlots={onClearBothSlots}
        inlineFeedback={renderInlineFeedback(false)}
      />

      <section className="flex-1 w-full min-w-0 overflow-x-clip md:overflow-y-auto px-3 sm:px-5 py-2.5 sm:py-3 space-y-3">
        {!searchOpen && activeFilterCount > 0 && (
          <AtelierActiveFilterChips
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            selectedStageLabel={selectedStageLabel}
            resultCount={filteredCards.length}
            t={t}
            onClearSearch={() => setSearchQuery('')}
            onClearCategory={() => setSelectedCategory('ALL')}
            onClearStage={() => setSelectedStageId('ALL')}
            onClearAll={clearAtelierFilters}
          />
        )}

        <AtelierCardDeck
          groupedCards={groupedCards}
          recipeByOutput={recipeByOutput}
          slotA={slotA}
          slotB={slotB}
          hintCardId={hintCardId}
          recentlyUnlockedSet={recentlyUnlockedSet}
          canDrag={canDrag}
          locale={locale}
          t={t}
          onPlaceInSlot={(id) => onPlaceInSlot(id)}
          onInspectCard={onInspectCard}
        />
      </section>

      <AtelierMobileDock
        slotA={slotA}
        slotB={slotB}
        slotACard={slotACard}
        slotBCard={slotBCard}
        synthFx={synthFx}
        locale={locale}
        t={t}
        onClearSlotA={onClearSlotA}
        onClearSlotB={onClearSlotB}
        onClearBothSlots={onClearBothSlots}
        inlineFeedback={renderInlineFeedback(true)}
      />
    </main>
  );
}
