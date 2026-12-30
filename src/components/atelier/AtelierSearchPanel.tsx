import type { RefObject } from 'react';
import { Check, Lock, Search, Settings, Trophy, X } from 'lucide-react';
import type { ChapterStage, Locale } from '../../types';
import { getLocalizedText } from '../../utils/helpers';
import type { UiTextMap } from '../../i18n';

export type AtelierCategoryFilter = 'ALL' | 'axiom' | 'catalyst' | 'theorem';

export interface AtelierSearchPanelProps {
  inputRef: RefObject<HTMLInputElement>;
  searchQuery: string;
  selectedCategory: AtelierCategoryFilter;
  selectedStageId: string;
  stages: ChapterStage[];
  unlockedSet: Set<string>;
  unlockedCollectible: number;
  totalCollectible: number;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
  activeStageIndex: number;
  allChaptersCleared: boolean;
  activeFilterCount: number;
  locale: Locale;
  t: UiTextMap;
  onSearchChange: (val: string) => void;
  onSelectCategory: (cat: AtelierCategoryFilter) => void;
  onSelectStage: (stageId: string) => void;
  onClearAll: () => void;
  onClose: () => void;
  onOpenSettings?: () => void;
}

export function AtelierSearchPanel({
  inputRef,
  searchQuery,
  selectedCategory,
  selectedStageId,
  stages,
  unlockedSet,
  unlockedCollectible,
  totalCollectible,
  sandboxMode,
  highestUnlockedStageIndex,
  activeStageIndex,
  allChaptersCleared,
  activeFilterCount,
  locale,
  t,
  onSearchChange,
  onSelectCategory,
  onSelectStage,
  onClearAll,
  onClose,
  onOpenSettings
}: AtelierSearchPanelProps) {
  const hasLockedChapters =
    !sandboxMode &&
    stages.some(
      (stage, idx) =>
        idx > highestUnlockedStageIndex &&
        !stage.theoremIds.some((tid) => unlockedSet.has(tid))
    );

  return (
    <div
      data-panel="atelier-search"
      className="sticky top-[var(--nav-height,58px)] md:static z-30 shrink-0 w-full min-w-0 border-b border-line-subtle bg-surface/95 backdrop-blur-md px-3 sm:px-5 py-2.5 space-y-2 shadow-sm animate-pop"
    >
      {/* Row 1: Search Input + Collection Count + Close */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-subtle border border-line-subtle text-base sm:text-xs text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t.close}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <span
          title={t.unlocked}
          className="shrink-0 font-mono text-xs font-semibold text-success px-2 py-1 rounded-lg bg-subtle border border-line-subtle tabular-nums"
        >
          {unlockedCollectible}/{totalCollectible}
        </span>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          title={t.close}
          className="shrink-0 w-8 h-8 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Row 2: Category Filter Pills + Reset */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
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
            onClick={() => onSelectCategory(cat.id)}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              selectedCategory === cat.id
                ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
            }`}
          >
            {cat.label}
          </button>
        ))}

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-medium text-ink-muted hover:text-ink underline ml-auto"
          >
            {t.clearFiltersBtn || 'Clear filters'}
          </button>
        )}
      </div>

      {/* Row 3: Scrollable Chapter Progression Pills + Fade Mask */}
      <div className="space-y-1.5 min-w-0">
        <div className="relative min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-8">
            <button
              type="button"
              onClick={() => onSelectStage('ALL')}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                selectedStageId === 'ALL'
                  ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                  : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
              }`}
            >
              {sandboxMode ? t.allChapters : t.allUnlockedChapters}
            </button>
            {stages.map((stage, idx) => {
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
                  onClick={() => onSelectStage(stage.id)}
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
                      : 'bg-subtle text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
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
          <div
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[rgb(var(--bg-surface))] to-transparent"
            aria-hidden="true"
          />
        </div>

        {hasLockedChapters && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
            <Lock className="w-3 h-3 shrink-0 opacity-75" />
            <span>{t.freeModeSettingsHint || 'Unlock all chapters with Free Mode in Settings.'}</span>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 font-medium text-brand-text hover:underline"
              >
                <Settings className="w-3 h-3" />
                <span>{t.openSettingsLink || 'Settings'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export interface AtelierActiveFilterChipsProps {
  searchQuery: string;
  selectedCategory: AtelierCategoryFilter;
  selectedStageLabel: string | null;
  resultCount: number;
  t: UiTextMap;
  onClearSearch: () => void;
  onClearCategory: () => void;
  onClearStage: () => void;
  onClearAll: () => void;
}

export function AtelierActiveFilterChips({
  searchQuery,
  selectedCategory,
  selectedStageLabel,
  resultCount,
  t,
  onClearSearch,
  onClearCategory,
  onClearStage,
  onClearAll
}: AtelierActiveFilterChipsProps) {
  const trimmed = searchQuery.trim();
  const catLabel =
    selectedCategory === 'axiom'
      ? t.catAxiom
      : selectedCategory === 'catalyst'
      ? t.catCatalyst
      : selectedCategory === 'theorem'
      ? t.catTheorem
      : null;

  if (!trimmed && !catLabel && !selectedStageLabel) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
      {trimmed && (
        <button
          type="button"
          onClick={onClearSearch}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition max-w-full"
        >
          <Search className="w-3 h-3 shrink-0 opacity-75" />
          <span className="truncate max-w-[140px]">&ldquo;{trimmed}&rdquo;</span>
          <X className="w-3 h-3 shrink-0" />
        </button>
      )}
      {catLabel && (
        <button
          type="button"
          onClick={onClearCategory}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
        >
          <span>{catLabel}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      {selectedStageLabel && (
        <button
          type="button"
          onClick={onClearStage}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand/12 border border-brand/35 text-brand-text transition"
        >
          <span>{selectedStageLabel}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      <span className="text-[11px] font-mono text-ink-muted ml-0.5">({resultCount})</span>
      <button
        type="button"
        onClick={onClearAll}
        className="text-[11px] text-ink-muted hover:text-ink underline ml-auto"
      >
        {t.clearFiltersBtn || 'Clear filters'}
      </button>
    </div>
  );
}
