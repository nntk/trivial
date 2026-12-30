import type { Locale, MathCard } from '../../../types';
import { getLocalizedText } from '../../../utils/helpers';
import { MathText } from '../../../utils/math';
import type { UiTextMap } from '../../../i18n';

export interface OperationalToolkitPanelProps {
  card: MathCard;
  autoNegation: string | null;
  locale: Locale;
  t: UiTextMap;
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
      {op?.whenToApply && (
        <div className="rounded-xl bg-amber-950/30 border border-amber-500/35 p-3.5 text-sm text-amber-50 leading-relaxed">
          <div className="text-[11px] uppercase tracking-wider font-bold text-amber-300 mb-1">
            {t.flashcardOpWhenToApply || 'When to Apply (Exam Cue)'}
          </div>
          <MathText content={getLocalizedText(op.whenToApply, locale)} />
        </div>
      )}

      {op?.hypothesisChecklist && op.hypothesisChecklist.length > 0 && (
        <div className="rounded-xl bg-cyan-950/35 border border-cyan-500/35 p-3.5 text-xs sm:text-sm text-cyan-50 space-y-1.5">
          <div className="text-[11px] uppercase tracking-wider font-bold text-cyan-300">
            {t.flashcardOpHypChecklist || 'Hypothesis Checklist'}
          </div>
          <ul className="space-y-1">
            {op.hypothesisChecklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-snug">
                <span className="text-cyan-300 font-bold shrink-0">☐</span>
                <div className="min-w-0">
                  <MathText content={getLocalizedText(item, locale)} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {op?.typicalTrap && (
        <div className="rounded-xl bg-rose-950/35 border border-rose-500/35 p-3.5 text-xs sm:text-sm text-rose-100 leading-relaxed">
          <div className="text-[11px] uppercase tracking-wider font-bold text-rose-300 mb-1">
            ⚠ {t.flashcardOpTypicalTrap || 'Typical Exam Trap'}
          </div>
          <MathText content={getLocalizedText(op.typicalTrap, locale)} />
        </div>
      )}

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
