import { useEffect, useState } from 'react';
import type { LeanVerification } from '../../types';
import { loadLeanSource } from '../../data/leanSources';
import { ModalShell } from '../shared/ModalShell';
import type { UiTextMap } from '../../i18n';

export interface LeanReceiptModalProps {
  receipt: LeanVerification | null;
  t: UiTextMap;
  onClose: () => void;
}

export function LeanReceiptModal({ receipt, t, onClose }: LeanReceiptModalProps) {
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const [loadingSource, setLoadingSource] = useState<boolean>(false);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);

  useEffect(() => {
    if (!receipt) {
      setLoadedSource(null);
      setLoadingSource(false);
      setLoadFailed(false);
      return;
    }
    if (receipt.leanSource && receipt.leanSource.trim()) {
      setLoadedSource(receipt.leanSource);
      setLoadingSource(false);
      setLoadFailed(false);
      return;
    }
    let cancelled = false;
    setLoadedSource(null);
    setLoadingSource(true);
    setLoadFailed(false);
    void loadLeanSource(receipt.theoremName)
      .then((src) => {
        if (!cancelled) {
          setLoadedSource(src ?? '');
          setLoadingSource(false);
          setLoadFailed(!src);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedSource('');
          setLoadingSource(false);
          setLoadFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [receipt]);

  if (!receipt) return null;

  const sourceText = receipt.leanSource?.trim() ? receipt.leanSource : loadedSource;
  const usesMathlibIntegral = Boolean(
    sourceText && /\b(?:IntervalIntegrable|intervalIntegral)\b/.test(sourceText)
  );

  return (
    <ModalShell
      open={Boolean(receipt)}
      onClose={onClose}
      ariaLabel={t.leanModalTitle}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
      dialogClassName="animate-pop w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-2xl bg-surface border border-theorem/40 p-5 space-y-4 shadow-2xl"
    >
        <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-theorem/15 text-theorem border border-theorem/35">
              ✓ {t.leanVerifiedBadge}
            </span>
            <h3 className="text-sm sm:text-base font-bold text-ink">{t.leanModalTitle}</h3>
          </div>
          <button
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-elevated hover:bg-hover text-ink-secondary hover:text-ink text-xs font-semibold"
          >
            {t.close}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl bg-subtle border border-line-subtle p-3">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
              {t.leanTheoremLabel}
            </div>
            <div className="font-mono text-theorem mt-1 break-all">{receipt.theoremName}</div>
          </div>
          <div className="rounded-xl bg-subtle border border-line-subtle p-3">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
              {t.leanEngineLabel}
            </div>
            <div className="font-mono text-ink mt-1">
              {receipt.engine} · {receipt.verifiedAt.slice(0, 10)}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-subtle border border-line-subtle p-3">
          <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold mb-1.5">
            {t.leanAxiomsLabel}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {receipt.axioms.length === 0 ? (
              <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-success/15 text-success border border-success/30">
                ∅
              </span>
            ) : (
              receipt.axioms.map((ax) => (
                <span
                  key={ax}
                  className="text-xs font-mono px-2 py-0.5 rounded-md bg-success/15 text-success border border-success/30"
                >
                  {ax}
                </span>
              ))
            )}
          </div>
        </div>

        {usesMathlibIntegral && (
          <div className="rounded-xl bg-subtle border border-line-subtle px-3 py-2 text-xs text-ink-secondary leading-relaxed">
            {t.leanLebesgueScopeNote}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
            {t.leanSourceLabel}
          </div>
          <pre
            data-testid="lean-receipt-source"
            className="text-xs font-mono text-ink bg-subtle border border-line-subtle rounded-xl p-3.5 overflow-x-auto leading-relaxed"
          >
            {loadingSource
              ? t.leanLoadingSource || 'Loading Lean 4 source…'
              : sourceText
              ? sourceText
              : loadFailed
              ? t.leanSourceOfflineFallback ||
                'Lean 4 source is unavailable offline until opened once online.'
              : '—'}
          </pre>
        </div>
    </ModalShell>
  );
}
