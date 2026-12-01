import type { LeanVerification } from '../../types';
import { ModalShell } from '../shared/ModalShell';

export interface LeanReceiptModalProps {
  receipt: LeanVerification | null;
  t: Record<string, string>;
  onClose: () => void;
}

export function LeanReceiptModal({ receipt, t, onClose }: LeanReceiptModalProps) {
  if (!receipt) return null;

  return (
    <ModalShell
      open={Boolean(receipt)}
      onClose={onClose}
      ariaLabel={t.leanModalTitle}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
      dialogClassName="animate-pop w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-teal-500/40 p-5 space-y-4 shadow-2xl"
    >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/40">
              ✓ {t.leanVerifiedBadge}
            </span>
            <h3 className="text-sm sm:text-base font-bold text-slate-100">{t.leanModalTitle}</h3>
          </div>
          <button
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
          >
            {t.close}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              {t.leanTheoremLabel}
            </div>
            <div className="font-mono text-teal-300 mt-1 break-all">{receipt.theoremName}</div>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              {t.leanEngineLabel}
            </div>
            <div className="font-mono text-slate-200 mt-1">
              {receipt.engine} · {receipt.verifiedAt.slice(0, 10)}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1.5">
            {t.leanAxiomsLabel}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {receipt.axioms.length === 0 ? (
              <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                (none — constructive)
              </span>
            ) : (
              receipt.axioms.map((ax) => (
                <span
                  key={ax}
                  className="text-xs font-mono px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                >
                  {ax}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            {t.leanSourceLabel}
          </div>
          <pre className="text-xs font-mono text-slate-200 bg-slate-950 border border-slate-800 rounded-xl p-3.5 overflow-x-auto leading-relaxed">
            {receipt.leanSource}
          </pre>
        </div>
    </ModalShell>
  );
}
