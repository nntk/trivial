import type { RefObject } from 'react';
import { MathText } from '../../../utils/math';
import { LATEX_CHIPS } from './canvasHelpers';
import type { UiTextMap } from '../../../i18n';

export interface ProofTextTabProps {
  textareaRef: RefObject<HTMLTextAreaElement>;
  proofDraft: string;
  compact: boolean;
  t: UiTextMap;
  onChangeDraft: (next: string) => void;
  onInsertChip: (snippet: string) => void;
}

export function ProofTextTab({
  textareaRef,
  proofDraft,
  compact,
  t,
  onChangeDraft,
  onInsertChip
}: ProofTextTabProps) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {LATEX_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => onInsertChip(chip.insert)}
            className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-mono text-amber-200 transition active:scale-95"
          >
            {chip.label}
          </button>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        rows={compact ? 3 : 4}
        value={proofDraft}
        onChange={(e) => onChangeDraft(e.target.value)}
        placeholder={t.aiProofPlaceholder}
        className="w-full rounded-xl bg-slate-900/90 border border-slate-700 p-2.5 text-base sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
      />
      {proofDraft.trim() && (
        <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-2.5 space-y-1">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
            {t.proofPreviewLabel}
          </div>
          <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <MathText content={proofDraft} cache={false} />
          </div>
        </div>
      )}
    </div>
  );
}
