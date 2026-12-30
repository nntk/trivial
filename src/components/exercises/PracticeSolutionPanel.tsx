import type {
  Locale,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../../types';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import { ProofRubricPanel, type ProofRubricPrefill } from './ProofRubricPanel';
import type { UiTextMap } from '../../i18n';

export interface PracticeSolutionPanelProps {
  exercise: PracticeExercise;
  effortBypassed: boolean;
  revealedHints: number;
  selfRated: SelfCheckConfidence | null;
  aiSuggestedRating: SelfCheckConfidence | null;
  rubricPrefill: ProofRubricPrefill | null;
  locale: Locale;
  t: UiTextMap;
  onSelfRate: (confidence: SelfCheckConfidence, missedTags?: MisconceptionTag[]) => void;
}

export function PracticeSolutionPanel({
  exercise,
  effortBypassed,
  revealedHints,
  selfRated,
  aiSuggestedRating,
  rubricPrefill,
  locale,
  t,
  onSelfRate
}: PracticeSolutionPanelProps) {
  return (
    <div className="mt-3.5 p-4 rounded-xl bg-emerald-950/35 border border-emerald-400/40 space-y-3 animate-pop">
      <div className="text-xs uppercase tracking-wider font-bold text-emerald-300">
        {t.solutionTitle}
      </div>
      <div className="text-sm sm:text-[15px] text-slate-100 leading-relaxed">
        <MathText content={getLocalizedText(exercise.solution, locale)} />
      </div>
      {exercise.kind === 'self_check' && exercise.rubric && (
        <ProofRubricPanel
          rubric={exercise.rubric}
          effortBypassed={effortBypassed}
          hintsUsed={revealedHints}
          submittedRating={selfRated}
          prefill={rubricPrefill}
          locale={locale}
          t={t}
          onConfirm={({ confidence, missedTags }) => onSelfRate(confidence, missedTags)}
        />
      )}
      {exercise.kind === 'self_check' && !exercise.rubric && (
        <div className="pt-2.5 border-t border-emerald-500/25 space-y-2">
          <div className="text-xs text-slate-300">
            {effortBypassed
              ? t.rubricCapEffortBypass || 'Solution revealed before attempt — Easy is capped at Good.'
              : t.selfRatePrompt}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={selfRated !== null}
              onClick={() => onSelfRate('again')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                selfRated === 'again'
                  ? 'ring-2 ring-rose-400 bg-rose-600/40 text-rose-100 border-rose-400'
                  : selfRated !== null
                  ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                  : aiSuggestedRating === 'again'
                  ? 'ring-2 ring-rose-400 bg-rose-500/25 text-rose-200 border-rose-400/60'
                  : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/40'
              }`}
            >
              ↻ {t.rateAgain}
            </button>
            <button
              disabled={selfRated !== null}
              onClick={() => onSelfRate('good')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                selfRated === 'good'
                  ? 'ring-2 ring-sky-400 bg-sky-600/40 text-sky-100 border-sky-400'
                  : selfRated !== null
                  ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                  : aiSuggestedRating === 'good'
                  ? 'ring-2 ring-sky-400 bg-sky-500/25 text-sky-200 border-sky-400/60'
                  : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border-sky-500/40'
              }`}
            >
              ✓ {t.rateGood}
            </button>
            <button
              disabled={selfRated !== null || effortBypassed}
              onClick={() => onSelfRate('easy')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                selfRated === 'easy'
                  ? 'ring-2 ring-emerald-400 bg-emerald-600/40 text-emerald-100 border-emerald-400'
                  : selfRated !== null || effortBypassed
                  ? 'bg-slate-900/60 text-slate-500 border-slate-800 cursor-not-allowed'
                  : aiSuggestedRating === 'easy'
                  ? 'ring-2 ring-emerald-400 bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-500/40'
              }`}
            >
              ★ {t.rateEasy}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
