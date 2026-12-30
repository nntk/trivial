import { AlertCircle, Compass, Lock } from 'lucide-react';
import type { AiPrerequisiteDiagnostic } from '../../types';
import { MathText } from '../../utils/math';
import type { UiTextMap } from '../../i18n';

export interface PrerequisiteRepairBannerProps {
  diagnostics: AiPrerequisiteDiagnostic[];
  t: UiTextMap;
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
    <div className="mt-3 rounded-xl bg-brand/10 border border-brand/35 p-3 space-y-2 animate-pop">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-text">
        <AlertCircle className="w-3.5 h-3.5 text-brand shrink-0" />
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
                ? 'bg-danger/10 border-danger/35 text-danger hover:bg-danger/20'
                : 'bg-brand/10 border-brand/35 text-brand-text hover:bg-brand/20'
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
