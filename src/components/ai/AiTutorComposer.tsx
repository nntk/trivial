import type { ClipboardEvent, RefObject } from 'react';
import { ArrowUp, ImagePlus, Sigma, Square, X } from 'lucide-react';
import type { UiTextMap } from '../../i18n';

const LATEX_CHIPS = [
  { label: '∀', snippet: '\\forall ' },
  { label: '∃', snippet: '\\exists ' },
  { label: 'ε', snippet: '\\varepsilon' },
  { label: 'δ', snippet: '\\delta' },
  { label: '∈', snippet: '\\in ' },
  { label: '⇒', snippet: '\\implies ' },
  { label: '∑', snippet: '\\sum_{k=1}^{n} ' },
  { label: 'lim', snippet: '\\lim_{n \\to \\infty} ' },
  { label: 'a/b', snippet: '\\frac{}{}' },
  { label: '$…$', snippet: '$$' }
];

export interface AiTutorComposerProps {
  input: string;
  attachedImage: string | null;
  showLatexBar: boolean;
  isSending: boolean;
  fileInputRef: RefObject<HTMLInputElement>;
  textareaRef: RefObject<HTMLTextAreaElement>;
  t: UiTextMap;
  onChangeInput: (next: string) => void;
  onClearImage: () => void;
  onToggleLatexBar: () => void;
  onInsertLatex: (snippet: string) => void;
  onAttachFile: (file: File) => void;
  onPaste: (e: ClipboardEvent) => void;
  onSend: () => void;
  onStop: () => void;
}

export function AiTutorComposer({
  input,
  attachedImage,
  showLatexBar,
  isSending,
  fileInputRef,
  textareaRef,
  t,
  onChangeInput,
  onClearImage,
  onToggleLatexBar,
  onInsertLatex,
  onAttachFile,
  onPaste,
  onSend,
  onStop
}: AiTutorComposerProps) {
  return (
    <div
      onPaste={onPaste}
      className="shrink-0 p-3 border-t border-line-subtle bg-surface space-y-2"
    >
      {attachedImage && (
        <div className="relative inline-block">
          <img
            src={attachedImage}
            alt="Preview"
            className="max-h-20 rounded-lg border border-line bg-canvas"
          />
          <button
            type="button"
            onClick={onClearImage}
            aria-label={t.close}
            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-surface border border-line text-ink-secondary hover:text-danger flex items-center justify-center"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {showLatexBar && (
        <div className="flex flex-wrap gap-1">
          {LATEX_CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => onInsertLatex(c.snippet)}
              className="px-2 py-0.5 rounded-md bg-subtle hover:bg-elevated border border-line-subtle text-[11px] font-mono text-ink transition"
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-1.5 items-end">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onAttachFile(f);
            e.target.value = '';
          }}
        />
        <div className="flex flex-col gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-7 h-7 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-muted hover:text-ink flex items-center justify-center transition"
            title={t.aiAttachImageBtn}
            aria-label={t.aiAttachImageBtn}
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLatexBar}
            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition ${
              showLatexBar
                ? 'bg-elevated border-line-strong text-ink'
                : 'bg-subtle hover:bg-elevated border-line-subtle text-ink-muted hover:text-ink'
            }`}
            title="LaTeX"
            aria-label="LaTeX"
          >
            <Sigma className="w-3.5 h-3.5" />
          </button>
        </div>

        <textarea
          ref={textareaRef}
          rows={2}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={t.aiInputPlaceholder}
          aria-label={t.aiInputPlaceholder}
          className="flex-1 resize-none rounded-xl bg-subtle border border-line-subtle px-3 py-2 text-base sm:text-sm text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
        />

        {isSending ? (
          <button
            type="button"
            onClick={onStop}
            className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition flex items-center justify-center shrink-0"
            title={t.aiStopBtn}
            aria-label={t.aiStopBtn}
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!input.trim() && !attachedImage}
            onClick={onSend}
            aria-label="Send"
            className="w-9 h-9 rounded-xl bg-brand text-ink-inverse hover:opacity-95 disabled:bg-subtle disabled:text-ink-muted disabled:border disabled:border-line-subtle transition flex items-center justify-center shrink-0"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
