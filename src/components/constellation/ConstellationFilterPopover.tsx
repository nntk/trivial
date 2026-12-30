import { useRef } from 'react';
import { Lock, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import type { ChapterStage, Locale } from '../../types';
import { getLocalizedText } from '../../utils/helpers';
import type { TheoremNodeStatus } from '../../utils/mastery';
import { CLUSTER_COLORS } from './constellationTypes';
import type { UiTextMap } from '../../i18n';

export interface ConstellationFilterPopoverProps {
  stages: ChapterStage[];
  statusFilter: 'ALL' | TheoremNodeStatus;
  stageFilter: string;
  craftableCount: number;
  activeFilterCount: number;
  locale: Locale;
  t: UiTextMap;
  onSelectStatus: (status: 'ALL' | TheoremNodeStatus) => void;
  onSelectStage: (stageId: string) => void;
  onClearFilters: () => void;
  onClose: () => void;
}

export function ConstellationFilterPopover({
  stages,
  statusFilter,
  stageFilter,
  craftableCount,
  activeFilterCount,
  locale,
  t,
  onSelectStatus,
  onSelectStage,
  onClearFilters,
  onClose
}: ConstellationFilterPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(popoverRef, true, { onEscape: onClose });

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={t.filtersBtn || 'Filters'}
        className="absolute right-0 top-10 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-surface border border-line shadow-xl p-4 space-y-3.5 animate-pop"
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
                onClick={onClearFilters}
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

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-ink-muted">
            {t.filterStatusLabel || 'Status'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: t.constellationAll, Icon: null },
                { id: 'craftable', label: t.graphCraftable, Icon: Sparkles, count: craftableCount },
                { id: 'mastered', label: t.masteryMastered, Icon: Star },
                { id: 'locked', label: t.bossLocked, Icon: Lock }
              ] as const
            ).map((f) => {
              const Icon = f.Icon;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectStatus(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                    statusFilter === f.id
                      ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                      : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                  }`}
                >
                  {Icon && <Icon className="w-3 h-3" />}
                  <span>
                    {f.label}
                    {'count' in f && f.count > 0 ? ` (${f.count})` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 pt-1 border-t border-line-subtle">
          <div className="text-[11px] font-medium text-ink-muted">
            {t.filterChapterLabel || 'Chapter'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSelectStage('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                stageFilter === 'ALL'
                  ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                  : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
              }`}
            >
              {t.allChapters}
            </button>
            {stages.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStage(st.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                  stageFilter === st.id
                    ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                    : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}
                />
                <span>{getLocalizedText(st.shortTitle, locale)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
