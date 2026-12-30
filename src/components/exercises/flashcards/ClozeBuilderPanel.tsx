import { Check, CheckCircle2, Puzzle, RotateCcw, RotateCw, Sparkles, XCircle } from 'lucide-react';
import { type ClozeDrill, normalizeLatexChip } from '../../../utils/flashcardDrills';
import { MathText } from '../../../utils/math';
import type { UiTextMap } from '../../../i18n';

export interface ClozeBuilderPanelProps {
  clozeDrill: ClozeDrill;
  filledBlanks: Record<string, string>;
  effectiveActiveBlankId: string | null;
  clozeChecked: boolean;
  allClozeFilled: boolean;
  allClozeCorrect: boolean;
  flipped: boolean;
  t: UiTextMap;
  onClickBlank: (blankId: string) => void;
  onSelectChip: (latex: string) => void;
  onCheckCloze: () => void;
  onClearWrongBlanks: () => void;
  onFlip: () => void;
}

export function ClozeBuilderPanel({
  clozeDrill,
  filledBlanks,
  effectiveActiveBlankId,
  clozeChecked,
  allClozeFilled,
  allClozeCorrect,
  flipped,
  t,
  onClickBlank,
  onSelectChip,
  onCheckCloze,
  onClearWrongBlanks,
  onFlip
}: ClozeBuilderPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] uppercase tracking-wider font-bold text-amber-300/90 flex items-center gap-1.5">
          <Puzzle className="w-3.5 h-3.5" />
          <span>{t.flashcardClozePrompt || 'Fill the missing formal pieces in order:'}</span>
        </div>
        {clozeDrill.hasQuantifierOrder && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-200 border border-violet-400/40">
            <Sparkles className="w-3 h-3" />
            <span>{t.flashcardQuantifierOrderBadge || 'Quantifier Order'}</span>
          </span>
        )}
      </div>

      {/* Formula with interactive blank pills */}
      <div className="rounded-xl bg-slate-950/95 border border-slate-700/85 px-4 py-4 overflow-x-auto">
        <div className="flex flex-wrap items-center gap-y-2 gap-x-1 text-base sm:text-lg text-white leading-relaxed">
          {clozeDrill.segments.map((seg, i) => {
            if (seg.kind === 'text') {
              const trimmed = seg.latex.trim();
              if (!trimmed) return null;
              return (
                <span key={`t_${i}`} className="inline-flex items-center">
                  <MathText content={`$${trimmed}$`} />
                </span>
              );
            }

            const filled = filledBlanks[seg.id];
            const isActive = !flipped && effectiveActiveBlankId === seg.id;
            const isCorrect =
              clozeChecked &&
              normalizeLatexChip(filled || '') === normalizeLatexChip(seg.answer);
            const isWrong = clozeChecked && !isCorrect;

            let pillCls =
              'bg-slate-900/90 border-slate-600/80 text-slate-300 hover:border-amber-400/70';
            if (isCorrect) {
              pillCls = 'bg-emerald-500/20 border-emerald-400 text-emerald-100';
            } else if (isWrong) {
              pillCls = 'bg-rose-500/20 border-rose-400 text-rose-100';
            } else if (isActive) {
              pillCls =
                'bg-amber-500/20 border-amber-400 text-amber-100 ring-2 ring-amber-400/35';
            } else if (filled) {
              pillCls = 'bg-sky-500/15 border-sky-400/60 text-sky-100';
            }

            return (
              <button
                key={seg.id}
                type="button"
                onClick={() => onClickBlank(seg.id)}
                disabled={flipped}
                title={t.flashcardBlankClickHint || 'Click to select or clear blank'}
                className={`inline-flex items-center justify-center min-w-[3.2rem] px-2.5 py-1 mx-0.5 rounded-lg border-2 border-dashed text-sm sm:text-base font-medium transition ${pillCls}`}
              >
                {filled ? (
                  <MathText content={`$${filled}$`} />
                ) : (
                  <span className="font-mono text-xs opacity-75">?</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chip Bank */}
      {!flipped && (
        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
            {t.flashcardChipBankLabel || 'Tap a token to fill the highlighted slot:'}
          </div>
          <div className="flex flex-wrap gap-2">
            {clozeDrill.chips.map((chip) => {
              const usedCount = Object.values(filledBlanks).filter(
                (v) => normalizeLatexChip(v) === normalizeLatexChip(chip.latex)
              ).length;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onSelectChip(chip.latex)}
                  className={`px-3 py-1.5 rounded-xl border text-sm transition active:scale-95 ${
                    usedCount > 0
                      ? 'bg-sky-500/15 border-sky-400/45 text-sky-100 hover:bg-sky-500/25'
                      : 'bg-slate-900/90 border-slate-700 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800/90'
                  }`}
                >
                  <MathText content={`$${chip.latex}$`} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Check / Retry feedback bar */}
      {!flipped && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onCheckCloze}
            disabled={!allClozeFilled}
            className={`flex-1 py-2.5 px-4 rounded-xl border text-sm font-bold transition inline-flex items-center justify-center gap-2 ${
              allClozeFilled
                ? 'bg-gradient-to-r from-emerald-500/25 to-sky-500/25 hover:from-emerald-500/35 hover:to-sky-500/35 border-emerald-400/55 text-emerald-100 active:scale-[0.99]'
                : 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{t.flashcardCheckClozeBtn || 'Check Formal Statement'}</span>
          </button>

          {clozeChecked && !allClozeCorrect && (
            <button
              type="button"
              onClick={onClearWrongBlanks}
              className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/45 text-rose-200 text-xs font-bold transition inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.flashcardClearWrongBtn || 'Retry Wrong'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onFlip}
            className="py-2.5 px-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold transition inline-flex items-center gap-1.5"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{t.flashcardFlipBtn}</span>
          </button>
        </div>
      )}

      {clozeChecked && !allClozeCorrect && !flipped && (
        <div className="rounded-xl bg-rose-950/40 border border-rose-500/35 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>
            {t.flashcardClozeWrongHint ||
              'Some slots are off — tap a red slot to replace it, or click Retry Wrong.'}
          </span>
        </div>
      )}

      {allClozeCorrect && (
        <div className="rounded-xl bg-emerald-950/45 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>
            {t.flashcardClozeExactMatch ||
              'Exact formal structure! Review the intuition below and rate your recall.'}
          </span>
        </div>
      )}
    </div>
  );
}
