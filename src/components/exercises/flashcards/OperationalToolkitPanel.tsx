import type { Locale, MathCard } from '../../../types';
import { getLocalizedText } from '../../../utils/helpers';
import { MathText } from '../../../utils/math';

export interface OperationalToolkitPanelProps {
  card: MathCard;
  autoNegation: string | null;
  locale: Locale;
  t: Record<string, string>;
}

export function OperationalToolkitPanel({
  card,
  autoNegation,
  locale,
  t
}: OperationalToolkitPanelProps) {
  const op = card.operational;
  const negLatex = op?.formalNegationLatex || autoNegation;
  const isAutoNeg = !op?.formalNegationLatex && Boolean(autoNegation);
  if (!op && !negLatex) return null;

  return (
    <div className="space-y-2.5">
      {op?.proofOpener && (
        <div className="rounded-xl bg-sky-950/35 border border-sky-500/35 p-3.5 text-sm text-slate-100 leading-relaxed">
          <div className="text-[11px] uppercase tracking-wider font-bold text-sky-300 mb-1">
            {t.flashcardOpProofOpener || 'Proof Opener (First Line)'}
          </div>
          <MathText content={getLocalizedText(op.proofOpener, locale)} />
        </div>
      )}

      {negLatex && (
        <div className="rounded-xl bg-violet-950/35 border border-violet-500/35 p-3.5 text-sm text-slate-100 space-y-1.5 overflow-x-auto">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider font-bold text-violet-300">
              {t.flashcardOpFormalNegation || 'Formal Negation (How It Fails)'}
            </span>
            {isAutoNeg && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-400/35">
                {t.flashcardOpAutoDerived || 'Auto-derived'}
              </span>
            )}
          </div>
          <div className="text-base text-white">
            <MathText content={`$$${negLatex}$$`} />
          </div>
          {op?.negationNote && (
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              <MathText content={getLocalizedText(op.negationNote, locale)} />
            </p>
          )}
        </div>
      )}

      {(op?.boundaryExample || op?.boundaryNonExample) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {op.boundaryExample && (
            <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/35 p-3 text-xs sm:text-sm text-emerald-100 leading-relaxed">
              <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-300 mb-1">
                ✓ {t.flashcardOpBoundaryExample || 'Boundary Example'}
              </div>
              <MathText content={getLocalizedText(op.boundaryExample, locale)} />
            </div>
          )}
          {op.boundaryNonExample && (
            <div className="rounded-xl bg-rose-950/35 border border-rose-500/35 p-3 text-xs sm:text-sm text-rose-100 leading-relaxed">
              <div className="text-[11px] uppercase tracking-wider font-bold text-rose-300 mb-1">
                ✗ {t.flashcardOpBoundaryNonExample || 'Near-Miss Non-Example'}
              </div>
              <MathText content={getLocalizedText(op.boundaryNonExample, locale)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
