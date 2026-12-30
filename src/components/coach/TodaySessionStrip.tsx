import { ArrowRight, Sparkles } from 'lucide-react';
import type { TodaySessionPlan } from '../../utils/studyCoach';
import type { UiTextMap } from '../../i18n';

export interface TodaySessionStripProps {
  plan: TodaySessionPlan;
  t: UiTextMap;
  onStartSession: () => void;
}

export function TodaySessionStrip({
  plan,
  t,
  onStartSession
}: TodaySessionStripProps) {
  if (plan.items.length === 0) return null;

  return (
    <div className="rounded-xl bg-surface/85 border border-line-subtle px-3 py-1.5 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-xs min-w-0 truncate">
        <Sparkles className="w-3.5 h-3.5 text-ink-muted shrink-0" />
        <span className="font-semibold text-ink shrink-0">
          {t.todaySessionTitle || "Today's Session"}
        </span>
        <span className="text-ink-muted font-mono truncate">
          {plan.items.length} {t.itemsShort || 'items'} · ~{plan.estimatedMinutes} min
        </span>
        {plan.semesterWeek && (
          <span className="hidden sm:inline text-[11px] font-mono px-1.5 py-0.5 rounded bg-axiom/12 text-axiom border border-axiom/30 shrink-0">
            W{plan.semesterWeek}
          </span>
        )}
      </div>

      <button
        type="button"
        data-testid="today-session-start-btn"
        onClick={onStartSession}
        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand/15 hover:bg-brand/25 border border-brand/40 text-brand-text text-xs font-semibold transition"
      >
        <span>{t.todaySessionStartBtn || 'Start'}</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  );
}
