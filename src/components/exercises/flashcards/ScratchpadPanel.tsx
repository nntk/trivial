import type { RefObject } from 'react';
import { Sigma } from 'lucide-react';
import { SCRATCHPAD_MATH_SYMBOLS } from '../../../utils/flashcardDrills';
import { MathText, normalizeLatexDelimiters } from '../../../utils/math';
import type { UiTextMap } from '../../../i18n';

export interface ScratchpadPanelProps {
  scratchRef: RefObject<HTMLTextAreaElement>;
  scratchDraft: string;
  scratchPreview: string | null;
  showSymbols: boolean;
  placeholder?: string;
  t: UiTextMap;
  onToggleSymbols: () => void;
  onInsertSymbol: (insert: string) => void;
  onChangeDraft: (next: string) => void;
}

export function ScratchpadPanel({
  scratchRef,
  scratchDraft,
  scratchPreview,
  showSymbols,
  placeholder,
  t,
  onToggleSymbols,
  onInsertSymbol,
  onChangeDraft
}: ScratchpadPanelProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleSymbols}
          aria-expanded={showSymbols}
          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium border transition ${
            showSymbols
              ? 'bg-elevated text-ink border-line'
              : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
          }`}
        >
          <Sigma className="w-3 h-3" />
          <span>{t.mathSymbolsToggle || 'Math symbols'}</span>
        </button>
      </div>

      {/* Collapsible Math Symbol Toolbar */}
      {showSymbols && (
        <div className="flex flex-wrap items-center gap-1">
          {SCRATCHPAD_MATH_SYMBOLS.map((sym) => (
            <button
              key={sym.label}
              type="button"
              title={sym.title}
              onClick={() => onInsertSymbol(sym.insert)}
              className="px-2 py-1 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-xs font-mono text-ink transition active:scale-95"
            >
              {sym.label}
            </button>
          ))}
        </div>
      )}

      <textarea
        ref={scratchRef}
        rows={3}
        value={scratchDraft}
        onChange={(e) => onChangeDraft(e.target.value)}
        placeholder={placeholder || t.flashcardScratchPlaceholder}
        className="w-full rounded-xl bg-subtle/80 border border-line-subtle p-3 text-base sm:text-sm font-mono text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
      />

      {scratchPreview && (
        <div className="rounded-xl bg-subtle/70 border border-line-subtle px-3.5 py-2 text-sm text-ink overflow-x-auto">
          <div className="text-[10px] uppercase tracking-wider font-medium text-ink-muted mb-0.5">
            {t.flashcardLivePreview || 'Live Preview'}
          </div>
          <MathText content={normalizeLatexDelimiters(scratchPreview)} cache={false} />
        </div>
      )}
    </div>
  );
}
