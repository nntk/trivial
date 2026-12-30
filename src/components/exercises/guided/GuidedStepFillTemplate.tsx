import { Check } from 'lucide-react';
import type { GuidedFillTemplateStep, Locale } from '../../../types';
import { getLocalizedText } from '../../../utils/helpers';
import { MathText } from '../../../utils/math';
import { playSlotClick } from '../../../utils/sfx';
import type { UiTextMap } from '../../../i18n';

type TemplateSegment =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; blankId: string };

export interface GuidedStepFillTemplateProps {
  step: GuidedFillTemplateStep;
  templateSegments: TemplateSegment[];
  shuffledTokens: NonNullable<GuidedFillTemplateStep['tokens']>;
  blankAnswers: Record<string, string>;
  blankStatus: Record<string, boolean>;
  activeBlankId: string | null;
  locale: Locale;
  t: UiTextMap;
  onChangeBlankAnswers: (next: Record<string, string>) => void;
  onChangeBlankStatus: (next: Record<string, boolean>) => void;
  onSetActiveBlankId: (id: string | null) => void;
  onClearError: () => void;
  onCheck: () => void;
}

export function GuidedStepFillTemplate({
  step,
  templateSegments,
  shuffledTokens,
  blankAnswers,
  blankStatus,
  activeBlankId,
  locale,
  t,
  onChangeBlankAnswers,
  onChangeBlankStatus,
  onSetActiveBlankId,
  onClearError,
  onCheck
}: GuidedStepFillTemplateProps) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 text-xs sm:text-sm text-slate-100 leading-loose flex flex-wrap items-center gap-1.5">
        {templateSegments.map((seg, idx) => {
          if (seg.kind === 'text') {
            return <MathText key={`t-${idx}`} content={seg.text} />;
          }
          const blank = step.blanks.find((b) => b.id === seg.blankId);
          const val = blankAnswers[seg.blankId] || '';
          const status = blankStatus[seg.blankId];
          const isFocused =
            activeBlankId === seg.blankId ||
            (!activeBlankId && step.blanks[0]?.id === seg.blankId);

          if (step.inputMode === 'freeform') {
            return (
              <input
                key={`b-${seg.blankId}`}
                type="text"
                value={val}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onCheck();
                  }
                }}
                onChange={(e) => {
                  onChangeBlankAnswers({ ...blankAnswers, [seg.blankId]: e.target.value });
                  const copy = { ...blankStatus };
                  delete copy[seg.blankId];
                  onChangeBlankStatus(copy);
                  onClearError();
                }}
                placeholder={blank?.placeholder || '…'}
                className={`w-28 sm:w-36 px-2 py-0.5 rounded-lg bg-slate-900 border font-mono text-base sm:text-xs text-amber-200 focus:outline-none ${
                  status === false
                    ? 'border-rose-500 bg-rose-950/40'
                    : status === true
                    ? 'border-emerald-400 bg-emerald-950/30'
                    : 'border-amber-400/60 focus:border-amber-300'
                }`}
              />
            );
          }

          const token = step.tokens?.find((tk) => tk.id === val);
          return (
            <button
              key={`b-${seg.blankId}`}
              type="button"
              onClick={() => {
                playSlotClick('A');
                if (val) {
                  const copy = { ...blankAnswers };
                  delete copy[seg.blankId];
                  onChangeBlankAnswers(copy);
                }
                onSetActiveBlankId(seg.blankId);
              }}
              className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold transition ${
                status === false
                  ? 'bg-rose-950/50 border-rose-500 text-rose-200'
                  : token
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                  : isFocused
                  ? 'bg-sky-500/15 border-sky-400 border-dashed text-sky-200'
                  : 'bg-slate-900 border-slate-700 border-dashed text-slate-400'
              }`}
            >
              {token ? (
                <MathText content={getLocalizedText(token.label, locale)} />
              ) : (
                <span>{blank?.placeholder || '___'}</span>
              )}
            </button>
          );
        })}
      </div>

      {step.inputMode === 'freeform' &&
        step.blanks.some((b) => (blankAnswers[b.id] || '').trim().length > 0) && (
          <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              {t.proofPreviewLabel}:
            </span>
            {step.blanks
              .filter((b) => (blankAnswers[b.id] || '').trim().length > 0)
              .map((b) => {
                const raw = (blankAnswers[b.id] || '').trim();
                const previewContent = raw.includes('$') ? raw : `$${raw}$`;
                return (
                  <span
                    key={`prev-${b.id}`}
                    className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 border border-slate-800"
                  >
                    <MathText content={previewContent} cache={false} />
                  </span>
                );
              })}
          </div>
        )}

      {step.inputMode === 'tokens' && shuffledTokens.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {shuffledTokens.map((tok) => (
            <button
              key={tok.id}
              type="button"
              onClick={() => {
                playSlotClick('B');
                onClearError();
                const targetBlank =
                  activeBlankId ||
                  step.blanks.find((b) => !blankAnswers[b.id])?.id ||
                  step.blanks[0]?.id;
                if (!targetBlank) return;
                const nextAns = { ...blankAnswers, [targetBlank]: tok.id };
                onChangeBlankAnswers(nextAns);
                onChangeBlankStatus({});
                const nextEmpty = step.blanks.find((b) => !nextAns[b.id]);
                onSetActiveBlankId(nextEmpty ? nextEmpty.id : null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-amber-400/60 text-xs font-semibold text-slate-100 transition active:scale-95"
            >
              <MathText content={getLocalizedText(tok.label, locale)} />
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onCheck}
        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition active:scale-95 inline-flex items-center gap-1.5"
      >
        <Check className="w-3.5 h-3.5" />
        <span>{t.guidedCheckStep}</span>
      </button>
    </div>
  );
}
