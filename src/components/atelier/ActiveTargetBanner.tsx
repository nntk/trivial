import { ChevronLeft, ChevronRight, Lightbulb, Target } from 'lucide-react';
import type { Locale, MathCard, SynthesisRecipe } from '../../types';
import { MathText } from '../../utils/math';
import { getCardText } from '../../utils/helpers';

export interface ActiveTargetBannerProps {
  targetRecipe: SynthesisRecipe | null;
  targetCard: MathCard | null;
  targetIndex: number;
  totalTargets: number;
  hintTier: 0 | 1 | 2 | 3;
  hintText: string | null;
  locale: Locale;
  t: Record<string, string>;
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
  if (!targetRecipe || !targetCard) return null;

  const txt = getCardText(targetCard, locale);

  return (
    <div
      data-tour="atelier-target"
      className="rounded-xl bg-surface border border-brand/30 p-3 sm:p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-text">
          <Target className="w-3.5 h-3.5 text-brand shrink-0" />
          <span>{t.atelierTargetLabel || 'Active Target'}</span>
          <span className="font-mono text-ink-muted">
            ({targetIndex + 1}/{totalTargets})
          </span>
          {targetRecipe.justificationCheck && (
            <span className="ml-1 text-[10px] font-medium normal-case tracking-normal px-1.5 py-0.5 rounded bg-axiom/12 text-axiom border border-axiom/30">
              {t.atelierGateBadge || 'Justification Check'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {totalTargets > 1 && (
            <div className="inline-flex items-center rounded-lg border border-line-subtle bg-subtle p-0.5">
              <button
                type="button"
                aria-label={t.atelierPrevTarget || 'Previous target'}
                onClick={onPrevTarget}
                className="p-1 rounded-md text-ink-secondary hover:text-ink hover:bg-elevated transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.atelierNextTarget || 'Next target'}
                onClick={onNextTarget}
                className="p-1 rounded-md text-ink-secondary hover:text-ink hover:bg-elevated transition"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onAdvanceHint}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand/12 hover:bg-brand/20 border border-brand/35 text-brand-text text-[11px] font-semibold transition"
          >
            <Lightbulb className="w-3 h-3" />
            <span>
              {hintTier === 0
                ? t.atelierHintBtn || 'Hint'
                : hintTier >= 3
                ? `${t.hintBtn} (3/3)`
                : `${t.nextHint} (${hintTier}/3)`}
            </span>
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <div className="text-xs sm:text-sm text-ink leading-relaxed">
          <span className="font-mono text-[11px] text-ink-muted mr-1.5">
            {targetCard.chapterRef}
          </span>
          <MathText content={txt.shortDesc || txt.title} />
        </div>
        {targetCard.formulaLatex && (
          <div className="text-xs sm:text-sm text-ink-secondary overflow-x-auto py-0.5">
            <MathText content={`$$${targetCard.formulaLatex}$$`} />
          </div>
        )}
      </div>

      {hintText && (
        <div className="rounded-lg bg-amber-950/25 border border-brand/30 px-3 py-2 text-xs text-ink flex items-start gap-2 animate-pop">
          <Lightbulb className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
          <div className="min-w-0">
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

      <div className="text-[11px] text-ink-muted">
        {t.atelierOpportunisticNote ||
          'Any valid pair from this chapter still unlocks its theorem.'}
      </div>
    </div>
  );
}
