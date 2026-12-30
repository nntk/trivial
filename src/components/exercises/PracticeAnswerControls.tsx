import { Check, X } from 'lucide-react';
import type { Locale, PracticeExercise } from '../../types';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import type { UiTextMap } from '../../i18n';

export interface PracticeAnswerControlsProps {
  exercise: PracticeExercise;
  shuffledOptions: NonNullable<PracticeExercise['options']>;
  selectedBool: boolean | null;
  selectedOption: string | null;
  isAnswered: boolean;
  isCorrect: boolean;
  locale: Locale;
  t: UiTextMap;
  onBoolChoice: (val: boolean) => void;
  onOptionChoice: (optId: string) => void;
}

export function PracticeAnswerControls({
  exercise,
  shuffledOptions,
  selectedBool,
  selectedOption,
  isAnswered,
  isCorrect,
  locale,
  t,
  onBoolChoice,
  onOptionChoice
}: PracticeAnswerControlsProps) {
  return (
    <>
      {exercise.kind === 'true_false' && (
        <div className="flex gap-2.5 mb-3.5">
          {[true, false].map((val) => {
            const chosen = selectedBool === val;
            const correct = exercise.correctBool === val;
            let cls =
              'flex-1 py-2.5 px-3.5 rounded-xl border text-sm sm:text-[15px] font-semibold transition ';
            if (!isAnswered) {
              cls +=
                'bg-slate-800/90 border-slate-600/90 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800';
            } else if (correct) {
              cls += 'bg-emerald-950/65 border-emerald-400 text-emerald-100';
            } else if (chosen) {
              cls += 'bg-rose-950/65 border-rose-400 text-rose-100';
            } else {
              cls += 'bg-slate-900/60 border-slate-800 text-slate-400';
            }
            return (
              <button
                key={String(val)}
                type="button"
                disabled={isAnswered}
                onClick={() => onBoolChoice(val)}
                className={`${cls} inline-flex items-center justify-center gap-1.5`}
              >
                {val ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                <span>{val ? t.trueLabel : t.falseLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {exercise.kind === 'multiple_choice' && shuffledOptions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3.5">
          {shuffledOptions.map((opt) => {
            const chosen = selectedOption === opt.id;
            const correct = exercise.correctOptionId === opt.id;
            let cls =
              'text-left p-3.5 rounded-xl border text-sm sm:text-[15px] leading-relaxed transition ';
            if (!isAnswered) {
              cls +=
                'bg-slate-800/80 border-slate-600/90 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800';
            } else if (correct) {
              cls += 'bg-emerald-950/65 border-emerald-400 text-emerald-50';
            } else if (chosen) {
              cls += 'bg-rose-950/65 border-rose-400 text-rose-50';
            } else {
              cls += 'bg-slate-900/60 border-slate-800 text-slate-400';
            }
            return (
              <button
                key={opt.id}
                disabled={isAnswered}
                onClick={() => onOptionChoice(opt.id)}
                className={cls}
              >
                <MathText content={getLocalizedText(opt.text, locale)} />
              </button>
            );
          })}
        </div>
      )}

      {isAnswered && (
        <div
          role={isCorrect ? 'status' : 'alert'}
          aria-live="polite"
          className={`text-sm font-medium px-3.5 py-2.5 rounded-xl mb-3 border inline-flex items-center gap-2 w-full ${
            isCorrect
              ? 'bg-emerald-950/45 border-emerald-400/45 text-emerald-200'
              : 'bg-rose-950/45 border-rose-400/45 text-rose-200'
          }`}
        >
          {isCorrect ? <Check className="w-4 h-4 shrink-0" /> : <X className="w-4 h-4 shrink-0" />}
          <span>{isCorrect ? t.correctFeedback : t.incorrectFeedback}</span>
        </div>
      )}
    </>
  );
}
