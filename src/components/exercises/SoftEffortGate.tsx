import { useState } from 'react';
import { Eye, Lightbulb, PenLine } from 'lucide-react';
import type { UiTextMap } from '../../i18n';

export interface SoftEffortGateProps {
  hasNextHint: boolean;
  t: UiTextMap;
  onSubmitAttempt: (draft: string) => void;
  onRequestHint: () => void;
  onBypassReveal: () => void;
  onCancel: () => void;
}

const MIN_EFFORT_CHARS = 12;

export function SoftEffortGate({
  hasNextHint,
  t,
  onSubmitAttempt,
  onRequestHint,
  onBypassReveal,
  onCancel
}: SoftEffortGateProps) {
  const [draft, setDraft] = useState('');
  const ready = draft.trim().length >= MIN_EFFORT_CHARS;

  return (
    <div className="mt-3 p-4 rounded-xl bg-amber-950/25 border border-brand/35 space-y-3 animate-pop">
      <div className="flex items-start gap-2">
        <PenLine className="w-4 h-4 text-brand shrink-0 mt-0.5" />
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-bold text-brand-text uppercase tracking-wider">
            {t.effortGateTitle || 'Quick Attempt Before Revealing'}
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {t.effortGateDesc ||
              'Sketch your first line, key theorem, or idea (at least 12 characters) for full Easy eligibility — or use the honest bypass below.'}
          </p>
        </div>
      </div>

      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={2}
        placeholder={t.effortGatePlaceholder || 'e.g. Let eps > 0. By definition of convergence, choose N >= ...'}
        className="w-full rounded-lg bg-surface border border-line-subtle focus:border-brand/60 focus:outline-none px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-ink-muted resize-y"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => onSubmitAttempt(draft.trim())}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-subtle disabled:text-ink-muted text-white text-xs font-semibold transition"
        >
          {t.effortGateUnlockBtn || 'Unlock Solution (Full Credit)'}
        </button>
        {hasNextHint && (
          <button
            type="button"
            onClick={onRequestHint}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-brand-text text-xs font-medium transition"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>{t.effortGateHintBtn || "I'm stuck → Tier 1 Hint"}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onBypassReveal}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary text-xs font-medium transition"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{t.effortGateBypassBtn || 'Reveal anyway (caps at Good)'}</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="ml-auto text-[11px] text-ink-muted hover:text-ink px-2 py-1 transition"
        >
          {t.cancelBtn || 'Cancel'}
        </button>
      </div>
    </div>
  );
}
