import { useMemo, useState } from 'react';
import { Check, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import type { BossPhase4AuditItem, Locale, MisconceptionTag } from '../../types';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import { deterministicShuffle } from '../../utils/shuffle';
import { playFizzle, playPhaseAdvance } from '../../utils/sfx';
import type { UiTextMap } from '../../i18n';

export interface BossPhase4AuditProps {
  bossId: string;
  items: BossPhase4AuditItem[];
  locale: Locale;
  t: UiTextMap;
  onMistake: (tag?: MisconceptionTag) => void;
  onAllPassed: () => void;
}

export function BossPhase4Audit({
  bossId,
  items,
  locale,
  t,
  onMistake,
  onAllPassed
}: BossPhase4AuditProps) {
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [pickedByItem, setPickedByItem] = useState<Record<string, string>>({});

  const allDone = items.length > 0 && solvedIds.length === items.length;

  const shuffledByItem = useMemo(() => {
    const map: Record<string, BossPhase4AuditItem['options']> = {};
    for (const item of items) {
      map[item.id] = deterministicShuffle(item.options, `boss_audit:${bossId}:${item.id}`);
    }
    return map;
  }, [bossId, items]);

  const handlePick = (item: BossPhase4AuditItem, optId: string) => {
    if (solvedIds.includes(item.id)) return;
    const opt = item.options.find((o) => o.id === optId);
    if (!opt) return;
    setPickedByItem((prev) => ({ ...prev, [item.id]: optId }));
    if (opt.isCorrect) {
      playPhaseAdvance();
      const next = [...solvedIds, item.id];
      setSolvedIds(next);
      if (next.length === items.length) {
        onAllPassed();
      }
    } else {
      playFizzle();
      onMistake(opt.misconceptionTag);
    }
  };

  return (
    <div className="rounded-xl bg-subtle/60 border border-axiom/40 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-axiom">
          <ShieldAlert className="w-4 h-4" />
          <span>{t.bossAuditTitle || 'Phase 4: Final Proof Audit'}</span>
        </div>
        <span className="text-[11px] font-mono text-ink-secondary">
          {solvedIds.length}/{items.length}
        </span>
      </div>

      <p className="text-xs text-ink-secondary leading-relaxed">
        {t.bossAuditDesc ||
          'Verify each critical step in the victory proof skeleton to seal your Q.E.D.'}
      </p>

      <div className="space-y-3">
        {items.map((item, idx) => {
          const solved = solvedIds.includes(item.id);
          const pickedId = pickedByItem[item.id];
          const pickedOpt = item.options.find((o) => o.id === pickedId);
          const opts = shuffledByItem[item.id] || item.options;

          return (
            <div
              key={item.id}
              data-audit-item-id={item.id}
              className={`rounded-xl border p-3 space-y-2 transition ${
                solved
                  ? 'bg-emerald-950/30 border-emerald-400/45'
                  : 'bg-surface border-line-subtle'
              }`}
            >
              <div className="flex items-start justify-between gap-2 text-xs sm:text-sm font-medium text-ink">
                <div className="min-w-0">
                  <span className="font-mono text-[11px] text-ink-muted mr-1.5">
                    #{idx + 1}
                  </span>
                  <MathText content={getLocalizedText(item.prompt, locale)} />
                </div>
                {solved && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              </div>

              <div className="space-y-1.5">
                {opts.map((opt) => {
                  const chosen = pickedId === opt.id;
                  const showOk = solved && opt.isCorrect;
                  const showBad = chosen && !opt.isCorrect;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-audit-option-id={opt.id}
                      disabled={solved}
                      onClick={() => handlePick(item, opt.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs leading-relaxed transition ${
                        showOk
                          ? 'bg-emerald-950/60 border-emerald-400 text-emerald-100'
                          : showBad
                          ? 'bg-rose-950/60 border-rose-400 text-rose-100'
                          : 'bg-subtle/70 hover:bg-elevated border-line-subtle hover:border-axiom/50 text-ink'
                      }`}
                    >
                      <span className="inline-flex items-start gap-2">
                        {showOk ? (
                          <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                        ) : showBad ? (
                          <X className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
                        ) : null}
                        <MathText content={getLocalizedText(opt.text, locale)} />
                      </span>
                    </button>
                  );
                })}
              </div>

              {pickedOpt && (
                <div
                  className={`text-xs px-2.5 py-2 rounded-lg border ${
                    pickedOpt.isCorrect
                      ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
                      : 'bg-rose-950/40 border-rose-500/35 text-rose-200'
                  }`}
                >
                  <MathText content={getLocalizedText(pickedOpt.feedback, locale)} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {allDone && (
        <div className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{t.bossAuditComplete || 'Proof audit complete — Boss defeated!'}</span>
        </div>
      )}
    </div>
  );
}
