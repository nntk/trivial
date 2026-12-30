import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Lightbulb, Target } from 'lucide-react';
import type { Locale, MathCard, SynthesisRecipe } from '../../types';
import { MathText } from '../../utils/math';
import { formatChapterRef, getCardText, stripTrailingRef } from '../../utils/helpers';
import type { UiTextMap } from '../../i18n';

export interface ActiveTargetBannerProps {
  targetRecipe: SynthesisRecipe | null;
  targetCard: MathCard | null;
  targetIndex: number;
  totalTargets: number;
  hintTier: 0 | 1 | 2 | 3;
  hintText: string | null;
  locale: Locale;
  t: UiTextMap;
  onPrevTarget: () => void;
  onNextTarget: () => void;
  onAdvanceHint: () => void;
}

export function ActiveTargetBanner({
  targetRecipe,
  targetCard,
  targetIndex,
  totalTargets,
  hintTier,
  hintText,
  locale,
  t,
  onPrevTarget,
  onNextTarget,
  onAdvanceHint
}: ActiveTargetBannerProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (!targetRecipe || !targetCard) return null;

  const txt = getCardText(targetCard, locale);
  const formattedRef = formatChapterRef(targetCard.chapterRef, locale);
  const cleanShortDesc = stripTrailingRef(txt.shortDesc || txt.title);

  if (collapsed) {
    return (
      <div
        data-tour="atelier-target"
        className="rounded-xl bg-surface border border-brand/30 px-3 py-2 flex items-center justify-between gap-2 min-w-0"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
          aria-expanded={false}
          aria-label={t.expandTargetLabel || 'Expand target'}
        >
          <Target className="w-3.5 h-3.5 text-brand shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-text shrink-0">
            {t.atelierTargetLabel || 'Active Target'}
          </span>
          <span className="font-mono text-xs text-ink-muted shrink-0">
            ({targetIndex + 1}/{totalTargets})
          </span>
          <span className="text-xs text-ink-secondary truncate">
            · {formattedRef}
          </span>
          <ChevronDown className="w-4 h-4 text-ink-muted shrink-0 ml-auto" />
        </button>

        <button
          type="button"
          onClick={onAdvanceHint}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand/12 hover:bg-brand/20 border border-brand/35 text-brand-text text-xs font-semibold transition"
        >
          <Lightbulb className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t.atelierHintBtn || 'Hint'}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-tour="atelier-target"
      className="h-full rounded-xl bg-surface border border-brand/30 p-3 space-y-2 min-w-0 flex flex-col justify-between"
    >
      <div className="space-y-2 min-w-0">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-text min-w-0">
            <Target className="w-3.5 h-3.5 text-brand shrink-0" />
            <span>{t.atelierTargetLabel || 'Active Target'}</span>
            <span className="font-mono text-ink-muted">
              ({targetIndex + 1}/{totalTargets})
            </span>
            {targetRecipe.justificationCheck && (
              <span className="text-[11px] font-medium normal-case tracking-normal px-1.5 py-0.5 rounded bg-axiom/12 text-axiom border border-axiom/30">
                {t.atelierGateBadge || 'Justification Check'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {totalTargets > 1 && (
              <div className="inline-flex items-center rounded-lg border border-line-subtle bg-subtle p-0.5 gap-0.5">
                <button
                  type="button"
                  aria-label={t.atelierPrevTarget || 'Previous target'}
                  onClick={onPrevTarget}
                  className="min-w-[40px] min-h-[40px] sm:min-w-[28px] sm:min-h-[26px] rounded-md text-ink-secondary hover:text-ink hover:bg-elevated flex items-center justify-center transition"
                >
                  <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={t.atelierNextTarget || 'Next target'}
                  onClick={onNextTarget}
                  className="min-w-[40px] min-h-[40px] sm:min-w-[28px] sm:min-h-[26px] rounded-md text-ink-secondary hover:text-ink hover:bg-elevated flex items-center justify-center transition"
                >
                  <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onAdvanceHint}
              className="inline-flex items-center gap-1 px-2.5 min-h-[38px] sm:min-h-[28px] rounded-lg bg-brand/12 hover:bg-brand/20 border border-brand/35 text-brand-text text-xs font-semibold transition"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>
                {hintTier === 0
                  ? t.atelierHintBtn || 'Hint'
                  : hintTier >= 3
                  ? `${t.hintBtn} (3/3)`
                  : `${t.nextHint} (${hintTier}/3)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-expanded={true}
              aria-label={t.collapseTargetLabel || 'Collapse target'}
              title={t.collapseTargetLabel || 'Collapse target'}
              className="sm:hidden min-w-[40px] min-h-[40px] rounded-lg border border-line-subtle bg-subtle text-ink-muted hover:text-ink flex items-center justify-center transition"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Statement & Formula */}
        <div className="space-y-1 min-w-0">
          <div className="text-xs sm:text-sm text-ink leading-relaxed break-words">
            <span className="font-mono text-xs text-ink-muted mr-1.5">
              {formattedRef}
            </span>
            <MathText content={cleanShortDesc} />
          </div>
          {targetCard.formulaLatex && (
            <div className="rounded-lg bg-subtle/45 px-2.5 py-1.5 text-xs sm:text-[13px] text-ink-secondary leading-relaxed break-words overflow-x-auto [scrollbar-width:thin] max-w-full">
              <MathText content={`$${targetCard.formulaLatex}$`} />
            </div>
          )}
        </div>

        {hintText && (
          <div className="rounded-lg bg-amber-950/25 border border-brand/30 px-3 py-2 text-xs text-ink flex items-start gap-2 animate-pop">
            <Lightbulb className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
            <div className="min-w-0 break-words">
              <span className="font-semibold text-brand-text mr-1.5">
                {hintTier === 1
                  ? t.hintTier1 || 'Tier 1'
                  : hintTier === 2
                  ? t.hintTier2 || 'Tier 2'
                  : t.hintTier3 || 'Tier 3'}
                :
              </span>
              <MathText content={hintText} />
            </div>
          </div>
        )}
      </div>

      <div className="text-[11px] text-ink-muted leading-snug">
        {t.atelierOpportunisticNote ||
          'Any valid pair from this chapter still unlocks its theorem.'}
      </div>
    </div>
  );
}
