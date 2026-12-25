import { AlertCircle, Compass, Lock } from 'lucide-react';
import type { AiPrerequisiteDiagnostic } from '../../types';
import { MathText } from '../../utils/math';

export interface PrerequisiteRepairBannerProps {
  diagnostics: AiPrerequisiteDiagnostic[];
  t: Record<string, string>;
  onInspectCard: (cardId: string) => void;
}

export function PrerequisiteRepairBanner({
  diagnostics,
  t,
  onInspectCard
}: PrerequisiteRepairBannerProps) {
  const gaps = diagnostics.filter((d) => d.status === 'locked' || d.status === 'weak').slice(0, 4);
  if (gaps.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl bg-amber-950/20 border border-amber-500/35 p-3 space-y-2 animate-pop">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>
          {t.prereqBackchainTitle || 'Prerequisite Gaps Detected — Review These First'}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {gaps.map((g) => (
          <button
            key={g.cardId}
            type="button"
            onClick={() => onInspectCard(g.cardId)}
            className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg border transition ${
              g.status === 'locked'
                ? 'bg-rose-950/40 border-rose-500/40 text-rose-200 hover:bg-rose-900/50'
                : 'bg-amber-950/40 border-amber-500/40 text-amber-100 hover:bg-amber-900/50'
            }`}
          >
            {g.status === 'locked' ? (
              <Lock className="w-3 h-3 shrink-0" />
            ) : (
              <Compass className="w-3 h-3 shrink-0" />
            )}
            <span className="font-mono text-[10px] opacity-80">{g.chapterRef}</span>
            <span className="truncate max-w-[180px]">
              <MathText content={g.title} />
            </span>
            <span className="text-[10px] opacity-75">
              ({g.status === 'locked' ? t.prereqLocked || 'locked' : t.prereqWeak || 'weak'})
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
