import { AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';
import type { CourseData, CourseProgressState } from '../../types';
import { getUnlockedStageIds } from '../../data/progressionRules';
import { getMisconceptionLabel, summarizeMisconceptions } from '../../utils/studyCoach';
import type { UiTextMap } from '../../i18n';

export interface MisconceptionLedgerCardProps {
  course: CourseData;
  progress: CourseProgressState;
  t: UiTextMap;
  onTrainWeakness: (target: { kind: 'exercise'; id: string } | { kind: 'counterexample'; drillId: string }) => void;
}

export function MisconceptionLedgerCard({
  course,
  progress,
  t,
  onTrainWeakness
}: MisconceptionLedgerCardProps) {
  const unlockedCardIds = new Set(progress.unlockedIds);
  const unlockedStageIds = getUnlockedStageIds(course, unlockedCardIds, progress.sandboxMode);
  const items = summarizeMisconceptions(course, progress.misconceptionLog, {
    unlockedStageIds,
    unlockedCardIds,
    sandboxMode: progress.sandboxMode
  });
  const maxCount = Math.max(1, ...items.map((i) => i.count));

  return (
    <div className="rounded-2xl bg-surface border border-line-subtle p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
          <AlertTriangle className="w-4 h-4 text-brand" />
          <span>{t.misconceptionLedgerTitle || 'Misconception Ledger'}</span>
        </div>
        <span className="text-[11px] font-mono text-ink-muted">
          {items.reduce((s, i) => s + i.count, 0)} {t.misconceptionLoggedShort || 'logged'}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl bg-subtle/60 border border-line-subtle p-4 text-xs text-ink-secondary flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" />
          <span>
            {t.misconceptionEmpty ||
              'No recurring proof errors logged yet. Mistakes from rubrics, counterexamples, and bosses appear here automatically.'}
          </span>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.tag}
              className="rounded-xl bg-subtle/60 border border-line-subtle p-3 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">
                  {getMisconceptionLabel(item.tag, t)}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-danger font-semibold">
                    ×{item.count}
                  </span>
                  {item.repairTarget && (
                    <button
                      type="button"
                      onClick={() => onTrainWeakness(item.repairTarget!)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand/15 hover:bg-brand/25 text-brand-text border border-brand/30 text-[11px] font-semibold transition"
                    >
                      <span>{t.trainWeaknessBtn || 'Repair'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-surface overflow-hidden border border-line-subtle">
                <div
                  className="h-full bg-danger/70 transition-all"
                  style={{ width: `${Math.max(12, Math.round((item.count / maxCount) * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
