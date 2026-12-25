import { SlidersHorizontal, X } from 'lucide-react';
import type { ExerciseDifficulty, ExerciseKind } from '../../types';
import { getDifficultyDot, getDifficultyLabel, getKindLabel } from './exerciseHelpers';

export interface PracticeFilterPopoverProps {
  difficultyFilter: 'ALL' | ExerciseDifficulty;
  kindFilter: 'ALL' | ExerciseKind;
  onlyDue: boolean;
  onlyMistakes: boolean;
  onlyUnsolved: boolean;
  dueCount: number;
  mistakeCount: number;
  activeFilterCount: number;
  t: Record<string, string>;
  onSelectDifficulty: (diff: 'ALL' | ExerciseDifficulty) => void;
  onSelectKind: (kind: 'ALL' | ExerciseKind) => void;
  onToggleDue: () => void;
  onToggleMistakes: () => void;
  onToggleUnsolved: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function PracticeFilterPopover({
  difficultyFilter,
  kindFilter,
  onlyDue,
  onlyMistakes,
  onlyUnsolved,
  dueCount,
  mistakeCount,
  activeFilterCount,
  t,
  onSelectDifficulty,
  onSelectKind,
  onToggleDue,
  onToggleMistakes,
  onToggleUnsolved,
  onClearAll,
  onClose
}: PracticeFilterPopoverProps) {
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label={t.filtersBtn || 'Filters'}
        className="absolute right-0 top-11 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-surface border border-line shadow-xl p-4 space-y-3.5 animate-pop"
      >
        <div className="flex items-center justify-between pb-2 border-b border-line-subtle">
          <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" />
            <span>{t.filtersBtn || 'Filters'}</span>
          </span>
          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[11px] font-medium text-ink-muted hover:text-ink underline"
              >
                {t.clearFiltersBtn || 'Clear filters'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-subtle transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Difficulty */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-ink-muted">
            {t.filterDifficultyLabel || 'Difficulty'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'warmup', 'standard', 'exam'] as const).map((diff) => {
              const active = difficultyFilter === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => onSelectDifficulty(diff)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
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
          </div>
        </div>

        {/* Exercise Type */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-ink-muted">
            {t.filterTypeLabel || 'Exercise Type'}
          </div>
          <div className="flex flex-wrap gap-1.5">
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                    active
                      ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                      : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                  }`}
                >
                  {k.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Toggles */}
        <div className="space-y-1.5 pt-1 border-t border-line-subtle">
          <div className="text-[11px] font-medium text-ink-muted">
            {t.filterStatusLabel || 'Status'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={onlyDue}
              onClick={onToggleDue}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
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
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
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
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                onlyUnsolved
                  ? 'bg-elevated text-ink font-semibold border-line'
                  : 'bg-subtle text-ink-secondary border-line-subtle hover:text-ink'
              }`}
            >
              {t.onlyUnsolved}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export interface PracticeActiveFilterChipsProps {
  difficultyFilter: 'ALL' | ExerciseDifficulty;
  kindFilter: 'ALL' | ExerciseKind;
  onlyDue: boolean;
  onlyMistakes: boolean;
  onlyUnsolved: boolean;
  resultCount: number;
  t: Record<string, string>;
  onClearDifficulty: () => void;
  onClearKind: () => void;
  onClearDue: () => void;
  onClearMistakes: () => void;
  onClearUnsolved: () => void;
  onClearAll: () => void;
}

export function PracticeActiveFilterChips({
  difficultyFilter,
  kindFilter,
  onlyDue,
  onlyMistakes,
  onlyUnsolved,
  resultCount,
  t,
  onClearDifficulty,
  onClearKind,
  onClearDue,
  onClearMistakes,
  onClearUnsolved,
  onClearAll
}: PracticeActiveFilterChipsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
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
