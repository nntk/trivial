import { ArrowRight, Sparkles } from 'lucide-react';
import type { TodaySessionPlan } from '../../utils/studyCoach';

export interface TodaySessionStripProps {
  plan: TodaySessionPlan;
  t: Record<string, string>;
  onStartSession: () => void;
}

export function TodaySessionStrip({
  plan,
  t,
  onStartSession
}: TodaySessionStripProps) {
  if (plan.items.length === 0) return null;

  return (
    <div className="rounded-xl bg-surface border border-line-subtle px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
        <Sparkles className="w-3.5 h-3.5 text-brand shrink-0" />
        <span className="font-semibold text-ink">
          {t.todaySessionTitle || "Today's Session"}
        </span>
        <span className="text-ink-muted font-mono">
          {plan.items.length} {t.itemsShort || 'items'} · ~{plan.estimatedMinutes} min
        </span>
        {plan.semesterWeek && (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-axiom/12 text-axiom border border-axiom/30">
            W{plan.semesterWeek}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onStartSession}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand/15 hover:bg-brand/25 border border-brand/35 text-brand-text text-[11px] font-semibold transition"
      >
        <span>{t.todaySessionStartBtn || 'Start'}</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  );
}
