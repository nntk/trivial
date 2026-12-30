import type { RefObject } from 'react';
import { LayoutList, Lock, Search, Square, X } from 'lucide-react';
import type { ChapterStage, ExerciseDifficulty, ExerciseKind, Locale } from '../../types';
import { getLocalizedText } from '../../utils/helpers';
import { getDifficultyDot, getDifficultyLabel, getKindLabel } from './exerciseHelpers';
import type { UiTextMap } from '../../i18n';

export interface PracticeSearchPanelProps {
  inputRef: RefObject<HTMLInputElement>;
  practiceSearch: string;
  practiceLayout: 'list' | 'focus';
  stages: ChapterStage[];
  selectedStageId: string;
  unlockedStageIds: Set<string>;
  exerciseCountByStage: Record<string, number>;
  totalUnlockedCount: number;
  difficultyFilter: 'ALL' | ExerciseDifficulty;
  kindFilter: 'ALL' | ExerciseKind;
  onlyDue: boolean;
  onlyMistakes: boolean;
  onlyUnsolved: boolean;
  dueCount: number;
  mistakeCount: number;
  activeFilterCount: number;
  locale: Locale;
  t: UiTextMap;
  onSearchChange: (val: string) => void;
  onSelectLayout: (layout: 'list' | 'focus') => void;
  onSelectStage: (stageId: string) => void;
  onSelectDifficulty: (diff: 'ALL' | ExerciseDifficulty) => void;
  onSelectKind: (kind: 'ALL' | ExerciseKind) => void;
  onToggleDue: () => void;
  onToggleMistakes: () => void;
  onToggleUnsolved: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function PracticeSearchPanel({
  inputRef,
  practiceSearch,
  practiceLayout,
  stages,
  selectedStageId,
  unlockedStageIds,
  exerciseCountByStage,
  totalUnlockedCount,
  difficultyFilter,
  kindFilter,
  onlyDue,
  onlyMistakes,
  onlyUnsolved,
  dueCount,
  mistakeCount,
  activeFilterCount,
  locale,
  t,
  onSearchChange,
  onSelectLayout,
  onSelectStage,
  onSelectDifficulty,
  onSelectKind,
  onToggleDue,
  onToggleMistakes,
  onToggleUnsolved,
  onClearAll,
  onClose
}: PracticeSearchPanelProps) {
  return (
    <div
      data-panel="practice-search"
      className="sticky top-[var(--nav-height,58px)] z-30 w-full border-b border-line-subtle bg-surface/95 backdrop-blur-md shadow-sm animate-pop"
    >
      <div className="max-w-5xl mx-auto px-3 sm:px-5 py-2.5 space-y-2.5">
        {/* Row 1: Search + List/Focus Switch + Close */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={practiceSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.exerciseSearchPlaceholder || t.searchPlaceholder}
              aria-label={t.exerciseSearchPlaceholder || t.searchPlaceholder}
              className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-subtle border border-line-subtle text-base sm:text-xs text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
            />
            {practiceSearch && (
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

          <div className="inline-flex rounded-lg bg-subtle p-0.5 border border-line-subtle shrink-0">
            <button
              type="button"
              aria-pressed={practiceLayout === 'list'}
              onClick={() => onSelectLayout('list')}
              title={t.practiceViewList || 'List'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition ${
                practiceLayout === 'list'
                  ? 'bg-elevated text-ink font-semibold shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.practiceViewList || 'List'}</span>
            </button>
            <button
              type="button"
              aria-pressed={practiceLayout === 'focus'}
              onClick={() => onSelectLayout('focus')}
              title={t.practiceViewFocus || 'Focus'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition ${
                practiceLayout === 'focus'
                  ? 'bg-elevated text-ink font-semibold shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Square className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.practiceViewFocus || 'Focus'}</span>
            </button>
          </div>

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

        {/* Row 2: Difficulty, Exercise Type & Status Chips + Reset */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {(['ALL', 'warmup', 'standard', 'exam'] as const).map((diff) => {
            const active = difficultyFilter === diff;
            return (
              <button
                key={diff}
                type="button"
                onClick={() => onSelectDifficulty(diff)}
                className={`px-2 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                    : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                }`}
              >
                {diff !== 'ALL' && (
                  <span className={`w-1.5 h-1.5 rounded-full ${getDifficultyDot(diff)}`} />
                )}
                <span>{diff === 'ALL' ? t.diffAll : getDifficultyLabel(diff, t)}</span>
              </button>
            );
          })}

          <span className="w-px h-5 bg-line-subtle mx-0.5 hidden sm:inline-block" aria-hidden="true" />

          {(
            [
              { id: 'ALL', label: t.kindFilterAll },
              { id: 'guided_proof', label: t.kindGuidedProof },
              { id: 'true_false', label: t.kindTrueFalse },
              { id: 'multiple_choice', label: t.kindMultipleChoice },
              { id: 'self_check', label: t.kindSelfCheck }
            ] as const
          ).map((k) => {
            const active = kindFilter === k.id;
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => onSelectKind(k.id)}
                className={`px-2 py-1 rounded-lg text-xs font-medium border transition ${
                  active
                    ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                    : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                }`}
              >
                {k.label}
              </button>
            );
          })}

          <span className="w-px h-5 bg-line-subtle mx-0.5 hidden sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            aria-pressed={onlyDue}
            onClick={onToggleDue}
            className={`px-2 py-1 rounded-lg text-xs font-medium border transition ${
              onlyDue
                ? 'bg-danger/15 text-danger border-danger/40'
                : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
            }`}
          >
            {t.onlyDueFilter} ({dueCount})
          </button>
          <button
            type="button"
            aria-pressed={onlyMistakes}
            onClick={onToggleMistakes}
            className={`px-2 py-1 rounded-lg text-xs font-medium border transition ${
              onlyMistakes
                ? 'bg-brand/15 text-brand-text border-brand/40'
                : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
            }`}
          >
            {t.onlyMistakesFilter} ({mistakeCount})
          </button>
          <button
            type="button"
            aria-pressed={onlyUnsolved}
            onClick={onToggleUnsolved}
            className={`px-2 py-1 rounded-lg text-xs font-medium border transition ${
              onlyUnsolved
                ? 'bg-elevated text-ink font-semibold border-line'
                : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
            }`}
          >
            {t.onlyUnsolved}
          </button>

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

        {/* Row 3: Scrollable Chapter Pill Rail + Right Fade Mask */}
        <div className="relative min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-8">
            <button
              type="button"
              onClick={() => onSelectStage('ALL')}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                selectedStageId === 'ALL'
                  ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                  : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
              }`}
            >
              {t.allUnlockedChapters} ({totalUnlockedCount})
            </button>
            {stages.map((st) => {
              const count = exerciseCountByStage[st.id] || 0;
              const unlocked = unlockedStageIds.has(st.id);
              const active = selectedStageId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStage(st.id)}
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                      : unlocked
                      ? 'bg-subtle text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
                      : 'bg-subtle/60 text-ink-muted/75 border-line-subtle'
                  }`}
                >
                  {!unlocked && <Lock className="w-3 h-3 opacity-75" />}
                  <span>{getLocalizedText(st.shortTitle, locale)}</span>
                  <span className="text-[11px] font-mono text-ink-muted">{count}</span>
                </button>
              );
            })}
          </div>
          <div
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[rgb(var(--bg-surface))] to-transparent"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}

export interface PracticeActiveFilterChipsProps {
  searchQuery: string;
  selectedStageLabel: string | null;
  difficultyFilter: 'ALL' | ExerciseDifficulty;
  kindFilter: 'ALL' | ExerciseKind;
  onlyDue: boolean;
  onlyMistakes: boolean;
  onlyUnsolved: boolean;
  resultCount: number;
  t: UiTextMap;
  onClearSearch: () => void;
  onClearStage: () => void;
  onClearDifficulty: () => void;
  onClearKind: () => void;
  onClearDue: () => void;
  onClearMistakes: () => void;
  onClearUnsolved: () => void;
  onClearAll: () => void;
}

export function PracticeActiveFilterChips({
  searchQuery,
  selectedStageLabel,
  difficultyFilter,
  kindFilter,
  onlyDue,
  onlyMistakes,
  onlyUnsolved,
  resultCount,
  t,
  onClearSearch,
  onClearStage,
  onClearDifficulty,
  onClearKind,
  onClearDue,
  onClearMistakes,
  onClearUnsolved,
  onClearAll
}: PracticeActiveFilterChipsProps) {
  const trimmed = searchQuery.trim();
  const hasAny =
    Boolean(trimmed) ||
    Boolean(selectedStageLabel) ||
    difficultyFilter !== 'ALL' ||
    kindFilter !== 'ALL' ||
    onlyDue ||
    onlyMistakes ||
    onlyUnsolved;

  if (!hasAny) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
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
      {difficultyFilter !== 'ALL' && (
        <button
          type="button"
          onClick={onClearDifficulty}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
        >
          <span>{getDifficultyLabel(difficultyFilter, t)}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      {kindFilter !== 'ALL' && (
        <button
          type="button"
          onClick={onClearKind}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
        >
          <span>{getKindLabel(kindFilter, t)}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      {onlyDue && (
        <button
          type="button"
          onClick={onClearDue}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger/12 border border-danger/30 text-danger transition"
        >
          <span>{t.onlyDueFilter}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      {onlyMistakes && (
        <button
          type="button"
          onClick={onClearMistakes}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand/12 border border-brand/30 text-brand-text transition"
        >
          <span>{t.onlyMistakesFilter}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      {onlyUnsolved && (
        <button
          type="button"
          onClick={onClearUnsolved}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-ink-secondary hover:text-ink transition"
        >
          <span>{t.onlyUnsolved}</span>
          <X className="w-3 h-3" />
        </button>
      )}
      <span className="text-[11px] font-mono text-ink-muted ml-1">({resultCount})</span>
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
