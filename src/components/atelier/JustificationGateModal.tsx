import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Lock, ShieldCheck, X } from 'lucide-react';
import type {
  Locale,
  MathCard,
  MisconceptionTag,
  SynthesisRecipe
} from '../../types';
import { MathText } from '../../utils/math';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import { deterministicShuffle } from '../../utils/shuffle';
import { playDiscovery, playFizzle } from '../../utils/sfx';
import { ModalShell } from '../shared/ModalShell';

export interface JustificationGateModalProps {
  recipe: SynthesisRecipe;
  outputCard: MathCard;
  inputCardA: MathCard;
  inputCardB: MathCard;
  locale: Locale;
  t: Record<string, string>;
  onPass: () => void;
  onWrongAttempt: (tag?: MisconceptionTag) => void;
  onCancel: () => void;
}

export function JustificationGateModal({
  recipe,
  outputCard,
  inputCardA,
  inputCardB,
  locale,
  t,
  onPass,
  onWrongAttempt,
  onCancel
}: JustificationGateModalProps) {
  const check = recipe.justificationCheck;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const alertRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPickedId(null);
    setWrongIds([]);
  }, [recipe.id]);

  const options = useMemo(
    () =>
      check
        ? deterministicShuffle(check.options, `just:${recipe.id}`)
        : [],
    [check, recipe.id]
  );

  const pickedOpt = options.find((o) => o.id === pickedId);

  useEffect(() => {
    if (pickedOpt && !pickedOpt.isCorrect && alertRef.current) {
      alertRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [pickedId, pickedOpt]);

  if (!check) return null;

  const handleSelect = (optId: string) => {
    const opt = options.find((o) => o.id === optId);
    if (!opt) return;
    setPickedId(optId);
    if (opt.isCorrect) {
      playDiscovery();
      onPass();
    } else {
      playFizzle();
      setWrongIds((prev) => (prev.includes(optId) ? prev : [...prev, optId]));
      onWrongAttempt(opt.misconceptionTag);
    }
  };

  return (
    <ModalShell
      open={true}
      onClose={onCancel}
      ariaLabel={t.justificationGateTitle || 'Why Does This Hold?'}
      backdropClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4"
      dialogClassName="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-surface border border-axiom/45 shadow-2xl overflow-hidden animate-pop"
    >
      {/* Pinned Header */}
      <div className="shrink-0 px-4 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-3.5 border-b border-line-subtle flex items-start justify-between gap-2.5">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-axiom">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{t.justificationGateTitle || 'Why Does This Hold?'}</span>
          </div>
          <div className="text-xs sm:text-sm font-semibold text-ink leading-snug break-words">
            <MathText content={getCardText(inputCardA, locale).title} /> +{' '}
            <MathText content={getCardText(inputCardB, locale).title} /> →{' '}
            <span className="text-theorem inline">
              <Lock className="w-3.5 h-3.5 inline-block align-text-bottom mr-1" />
              <MathText content={getCardText(outputCard, locale).title} />
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t.cancelBtn || 'Close'}
          className="shrink-0 w-8 h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
        <div className="rounded-xl bg-subtle/80 border border-line-subtle p-3 sm:p-3.5 text-xs sm:text-sm text-ink leading-relaxed overflow-x-auto break-words">
          <MathText content={getLocalizedText(check.prompt, locale)} />
        </div>

        <div className="space-y-2">
          {options.map((opt) => {
            const triedWrong = wrongIds.includes(opt.id);
            const activeWrong = pickedId === opt.id && !opt.isCorrect;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt.id)}
                className={`w-full text-left p-3 min-h-[44px] rounded-xl border text-xs sm:text-sm leading-relaxed transition ${
                  activeWrong
                    ? 'bg-rose-950/60 border-rose-400 text-rose-100 animate-shake'
                    : triedWrong
                    ? 'bg-rose-950/30 border-rose-500/40 text-rose-200/80'
                    : 'bg-subtle/70 hover:bg-elevated border-line-subtle hover:border-axiom/60 text-ink'
                }`}
              >
                <div className="flex items-start gap-2">
                  {triedWrong ? (
                    <X className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <Check className="w-4 h-4 opacity-20 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1 overflow-x-auto break-words">
                    <MathText content={getLocalizedText(opt.text, locale)} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {pickedOpt && !pickedOpt.isCorrect && (
          <div
            ref={alertRef}
            role="alert"
            className="rounded-xl bg-rose-950/45 border border-rose-400/50 p-3 text-xs sm:text-sm text-rose-100 leading-relaxed space-y-1 overflow-x-auto break-words"
          >
            <div className="font-semibold text-rose-200">
              {t.justificationStillLocked || 'Theorem remains locked — try again:'}
            </div>
            <MathText content={getLocalizedText(pickedOpt.feedback, locale)} />
          </div>
        )}
      </div>
    </ModalShell>
  );
}
