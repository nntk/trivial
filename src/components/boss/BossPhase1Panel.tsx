import { Check, Sparkles, X } from 'lucide-react';
import type {
  BossDistractorHypothesis,
  BossHypothesis,
  Locale,
  MisconceptionTag
} from '../../types';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import type { UiTextMap } from '../../i18n';

export type Phase1Item =
  | { kind: 'valid'; id: string; hyp: BossHypothesis }
  | { kind: 'distractor'; id: string; dist: BossDistractorHypothesis };

export interface BossPhase1PanelProps {
  items: Phase1Item[];
  extractedHypIds: string[];
  rejectedDistractorIds: string[];
  feedback: { type: 'error' | 'success' | 'hint'; message: string; key: number } | null;
  locale: Locale;
  t: UiTextMap;
  onExtract: (hyp: BossHypothesis) => void;
  onRejectDistractor: (distId: string, reason: string, tag?: MisconceptionTag) => void;
}

export function BossPhase1Panel({
  items,
  extractedHypIds,
  rejectedDistractorIds,
  feedback,
  locale,
  t,
  onExtract,
  onRejectDistractor
}: BossPhase1PanelProps) {
  return (
    <div className="space-y-2.5 pt-1">
      <p className="text-xs sm:text-sm text-ink-secondary font-medium">{t.phase1Instruction}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((entry) => {
          if (entry.kind === 'valid') {
            const hyp = entry.hyp;
            const isExtracted = extractedHypIds.includes(hyp.cardId);
            return (
              <button
                key={hyp.id}
                type="button"
                data-phase1-id={hyp.id}
                onClick={() => onExtract(hyp)}
                disabled={isExtracted}
                className={`text-left rounded-xl p-3.5 border transition ${
                  isExtracted
                    ? 'bg-success/10 border-success/35 text-success cursor-default'
                    : 'bg-subtle/70 hover:bg-elevated border-line-subtle hover:border-line-strong text-ink cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      isExtracted ? 'text-success' : 'text-brand-text'
                    }`}
                  >
                    {isExtracted ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{isExtracted ? t.extracted : t.clickToExtract}</span>
                  </span>
                </div>
                <div className="text-sm font-medium text-ink">
                  <MathText content={getLocalizedText(hyp.text, locale)} />
                </div>
              </button>
            );
          }
          const dist = entry.dist;
          const rejected = rejectedDistractorIds.includes(dist.id);
          return (
            <button
              key={dist.id}
              type="button"
              data-phase1-id={dist.id}
              onClick={() =>
                onRejectDistractor(
                  dist.id,
                  getLocalizedText(dist.rejectReason, locale),
                  dist.misconceptionTag
                )
              }
              className={`text-left rounded-xl p-3.5 border transition ${
                rejected
                  ? 'bg-danger/10 border-danger/45 text-danger/90'
                  : 'bg-subtle/70 hover:bg-elevated border-line-subtle hover:border-line-strong text-ink cursor-pointer'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    rejected ? 'text-danger' : 'text-brand-text'
                  }`}
                >
                  {rejected ? <X className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                  <span>
                    {rejected
                      ? t.bossDistractorRejected || 'Not needed / Invalid'
                      : t.clickToExtract}
                  </span>
                </span>
              </div>
              <div
                className={`text-sm font-medium ${rejected ? 'line-through opacity-75' : 'text-ink'}`}
              >
                <MathText content={getLocalizedText(dist.text, locale)} />
              </div>
            </button>
          );
        })}
      </div>
      {feedback && (
        <div
          key={feedback.key}
          role="alert"
          className="rounded-xl bg-danger/10 border border-danger/35 px-3.5 py-2.5 text-xs sm:text-sm text-danger"
        >
          <MathText content={feedback.message} />
        </div>
      )}
    </div>
  );
}
