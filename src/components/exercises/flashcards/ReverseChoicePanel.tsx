import { MathText } from '../../../utils/math';
import type { MathCard } from '../../../types';
import type { UiTextMap } from '../../../i18n';

export interface ReverseChoiceOption {
  cardId: string;
  title: string;
  chapterRef: string;
  isCorrect: boolean;
}

export interface ReverseChoicePanelProps {
  card: MathCard;
  choices: ReverseChoiceOption[];
  selectedReverseId: string | null;
  flipped: boolean;
  t: UiTextMap;
  onPickOption: (cardId: string, isCorrect: boolean) => void;
}

export function ReverseChoicePanel({
  card,
  choices,
  selectedReverseId,
  flipped,
  t,
  onPickOption
}: ReverseChoicePanelProps) {
  return (
    <div className="space-y-3 py-1">
      <div className="text-[11px] uppercase tracking-wider font-bold text-sky-300/90">
        {t.flashcardReversePrompt || 'Which definition or theorem is stated here?'}
      </div>
      {card.formulaLatex && (
        <div className="rounded-xl bg-slate-950/95 border border-slate-700/85 px-4 py-4 overflow-x-auto text-base sm:text-lg text-white">
          <MathText content={`$$${card.formulaLatex}$$`} />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        {choices.map((opt) => {
          const isPicked = selectedReverseId === opt.cardId;
          const showResult = selectedReverseId !== null || flipped;
          let btnCls =
            'bg-slate-950/80 border-slate-700/80 text-slate-100 hover:border-sky-400/70 hover:bg-slate-900';
          if (showResult) {
            if (opt.isCorrect) {
              btnCls = 'bg-emerald-500/20 border-emerald-400 text-emerald-100';
            } else if (isPicked) {
              btnCls = 'bg-rose-500/20 border-rose-400 text-rose-100';
            } else {
              btnCls = 'bg-slate-950/40 border-slate-800 text-slate-500';
            }
          }
          return (
            <button
              key={opt.cardId}
              type="button"
              disabled={showResult}
              onClick={() => onPickOption(opt.cardId, opt.isCorrect)}
              className={`text-left p-3 rounded-xl border text-xs sm:text-sm font-semibold transition ${btnCls}`}
            >
              <div>
                <MathText content={opt.title} />
              </div>
              {showResult && (
                <div className="text-[11px] font-mono opacity-75 mt-0.5">
                  {opt.chapterRef}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
