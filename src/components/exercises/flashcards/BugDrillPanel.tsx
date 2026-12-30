import { Bug, CheckCircle2, RotateCw, ShieldCheck, XCircle } from 'lucide-react';
import type { MutationDrill } from '../../../utils/flashcardDrills';
import { MathText } from '../../../utils/math';
import { getMutationExplanation } from './flashcardHelpers';
import type { UiTextMap } from '../../../i18n';

export interface BugDrillPanelProps {
  mutationDrill: MutationDrill;
  bugPickedId: string | 'VALID' | null;
  flipped: boolean;
  t: UiTextMap;
  onPickBugChoice: (choice: string | 'VALID') => void;
  onFlip: () => void;
}

export function BugDrillPanel({
  mutationDrill,
  bugPickedId,
  flipped,
  t,
  onPickBugChoice,
  onFlip
}: BugDrillPanelProps) {
  const isResolved = bugPickedId !== null || flipped;
  const pickedCorrect =
    bugPickedId === 'VALID'
      ? mutationDrill.isValidStatement
      : bugPickedId !== null && mutationDrill.mutatedSegmentIds.includes(bugPickedId);

  return (
    <div className="space-y-3">
      <div className="text-[11px] uppercase tracking-wider font-bold text-rose-300/90 flex items-center gap-1.5">
        <Bug className="w-3.5 h-3.5" />
        <span>
          {t.flashcardBugPrompt ||
            'Inspect carefully: tap the subtle bug, or mark the statement as valid.'}
        </span>
      </div>

      {/* Clickable Formula Tokens */}
      <div className="rounded-xl bg-slate-950/95 border border-slate-700/85 px-4 py-4 overflow-x-auto">
        <div className="flex flex-wrap items-center gap-y-2 gap-x-1 text-base sm:text-lg text-white leading-relaxed">
          {mutationDrill.segments.map((seg) => {
            const trimmed = seg.latex.trim();
            if (!trimmed) return null;
            if (!seg.clickable) {
              return (
                <span key={seg.id} className="inline-flex items-center">
                  <MathText content={`$${trimmed}$`} />
                </span>
              );
            }

            const isPicked = bugPickedId === seg.id;
            let tokCls =
              'bg-slate-900/80 border-slate-700/80 text-white hover:border-amber-400/75 hover:bg-amber-500/15';
            if (isResolved) {
              if (seg.isMutated) {
                tokCls = isPicked
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-rose-500/20 border-rose-400 text-rose-100';
              } else if (isPicked) {
                tokCls = 'bg-rose-500/20 border-rose-400 text-rose-200';
              } else {
                tokCls = 'bg-slate-900/40 border-slate-800/70 text-slate-300';
              }
            }

            return (
              <button
                key={seg.id}
                type="button"
                disabled={isResolved}
                onClick={() => onPickBugChoice(seg.id)}
                className={`inline-flex items-center px-2 py-0.5 mx-0.5 rounded-lg border transition ${tokCls}`}
              >
                <MathText content={`$${trimmed}$`} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Action bar before selection */}
      {!isResolved && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onPickBugChoice('VALID')}
            className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 text-sm font-bold transition inline-flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t.flashcardBugValidBtn || 'Statement is Valid ✓'}</span>
          </button>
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

      {/* Bug Result & Diff Banner */}
      {isResolved && (
        <div
          className={`rounded-xl border p-3.5 text-xs sm:text-sm space-y-2 ${
            bugPickedId === null
              ? 'bg-slate-900/80 border-slate-700 text-slate-200'
              : pickedCorrect
                ? 'bg-emerald-950/45 border-emerald-500/45 text-emerald-100'
                : 'bg-rose-950/45 border-rose-500/45 text-rose-100'
          }`}
        >
          <div className="font-bold flex items-center gap-2">
            {bugPickedId !== null &&
              (pickedCorrect ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
              ))}
            <span>
              {mutationDrill.isValidStatement
                ? t.flashcardBugWasValid || 'This statement had no bug — it was completely valid.'
                : pickedCorrect
                  ? t.flashcardBugSpotted || 'Sharp eye! You caught the subtle bug.'
                  : t.flashcardBugMissed || 'Subtle bug spotted below — compare the mutated token with the original:'}
            </span>
          </div>

          {!mutationDrill.isValidStatement && (
            <>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {mutationDrill.segments
                  .filter((s) => s.isMutated)
                  .map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700/80 text-xs sm:text-sm"
                    >
                      <span className="line-through text-rose-300">
                        <MathText content={`$${s.latex}$`} />
                      </span>
                      <span className="text-slate-400">→</span>
                      <span className="text-emerald-300 font-semibold">
                        <MathText content={`$${s.originalLatex || ''}$`} />
                      </span>
                    </span>
                  ))}
              </div>
              <p className="text-xs text-slate-200/95 leading-relaxed">
                {getMutationExplanation(mutationDrill.mutationKind, t)}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
