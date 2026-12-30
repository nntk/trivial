import { useMemo, useState } from 'react';
import { Award, CalendarClock, FileCheck, Lock, RotateCcw } from 'lucide-react';
import type { CourseData, CourseProgressState, Locale } from '../../types';
import { getLocalizedText } from '../../utils/helpers';
import {
  type CourseMasterySummary,
  computeReviewForecast,
  getTodayKey
} from '../../utils/mastery';
import type { UiTextMap } from '../../i18n';

export function ChapterMasteryCard({
  summary,
  locale,
  t,
  onPracticeStage
}: {
  summary: CourseMasterySummary;
  locale: Locale;
  t: UiTextMap;
  onPracticeStage: (stageId: string) => void;
}) {
  return (
    <div className="rounded-2xl bg-surface border border-line-subtle overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-line-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">{t.chapterMasteryTitle}</h2>
          <span className="text-xs font-mono text-ink-muted">
            {summary.exercisePointsEarned.toLocaleString()} /{' '}
            {summary.exercisePointsMax.toLocaleString()} {t.masteryPtsShort}
          </span>
        </div>

        <div className="h-2 rounded-full bg-subtle overflow-hidden flex">
          {(
            [
              { key: 'mastered', color: 'bg-amber-400' },
              { key: 'proficient', color: 'bg-emerald-500' },
              { key: 'familiar', color: 'bg-sky-500' },
              { key: 'attempted', color: 'bg-rose-500' },
              { key: 'not_started', color: 'bg-transparent' }
            ] as const
          ).map((seg) => {
            const count = summary.levelCounts[seg.key];
            if (count === 0) return null;
            return (
              <div
                key={seg.key}
                className={`${seg.color} h-full transition-all duration-500`}
                style={{ width: `${(count / Math.max(1, summary.exerciseTotal)) * 100}%` }}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            {t.masteryMastered}: <b className="font-mono text-ink">{summary.levelCounts.mastered}</b>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {t.masteryProficient}: <b className="font-mono text-ink">{summary.levelCounts.proficient}</b>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            {t.masteryFamiliar}: <b className="font-mono text-ink">{summary.levelCounts.familiar}</b>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            {t.masteryAttempted}: <b className="font-mono text-ink">{summary.levelCounts.attempted}</b>
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-muted">
            <span className="w-2 h-2 rounded-full bg-line-strong" />
            {t.masteryNotStarted}: <b className="font-mono">{summary.levelCounts.not_started}</b>
          </span>
        </div>
      </div>

      <div className="divide-y divide-line-subtle">
        {summary.chapterStats.map((ch) => {
          const totalEx = Math.max(1, ch.exercisesTotal);
          return (
            <div key={ch.stage.id} className="px-4 sm:px-5 py-3 space-y-2 hover:bg-subtle/40 transition-colors">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-medium text-ink truncate">
                    {getLocalizedText(ch.stage.label, locale)}
                  </span>
                  {ch.dueCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-danger/12 text-danger border border-danger/30">
                      <RotateCcw className="w-2.5 h-2.5" />
                      {ch.dueCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] font-mono text-ink-muted">
                    {ch.theoremsDone}/{ch.theoremsTotal} {t.theoremsShort}
                  </span>
                  <span className="text-xs font-semibold font-mono text-ink w-9 text-right tabular-nums">
                    {ch.masteryPct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onPracticeStage(ch.stage.id)}
                    className="px-2.5 py-1 rounded-lg bg-subtle hover:bg-elevated text-ink-secondary hover:text-ink text-[11px] font-medium border border-line-subtle transition inline-flex items-center gap-1"
                  >
                    {!ch.isUnlocked && <Lock className="w-3 h-3 opacity-70" />}
                    <span>{t.practiceChapterBtn}</span>
                  </button>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-subtle overflow-hidden flex">
                <div className="bg-amber-400 h-full" style={{ width: `${(ch.levelCounts.mastered / totalEx) * 100}%` }} />
                <div className="bg-emerald-500 h-full" style={{ width: `${(ch.levelCounts.proficient / totalEx) * 100}%` }} />
                <div className="bg-sky-500 h-full" style={{ width: `${(ch.levelCounts.familiar / totalEx) * 100}%` }} />
                <div className="bg-rose-500 h-full" style={{ width: `${(ch.levelCounts.attempted / totalEx) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReviewInsightsGrid({
  course,
  progress,
  t,
  onStartReviewQueue,
  onOpenFlashcards
}: {
  course: CourseData;
  progress: CourseProgressState;
  t: UiTextMap;
  onStartReviewQueue: () => void;
  onOpenFlashcards?: () => void;
}) {
  const [insightsTab, setInsightsTab] = useState<'activity' | 'exams'>('activity');

  const recentDays = useMemo(() => {
    const out: Array<{ key: string; label: string; xp: number; solved: number }> = [];
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const dayOfMonth = today.getDate();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(y, m, dayOfMonth - i);
      const key = getTodayKey(d.getTime());
      const entry = progress.dailyActivity[key] || { xp: 0, solved: 0 };
      out.push({ key, label: `${d.getDate()}.${d.getMonth() + 1}`, xp: entry.xp, solved: entry.solved });
    }
    return out;
  }, [progress.dailyActivity]);

  const maxDailyXp = Math.max(50, ...recentDays.map((d) => d.xp));
  const reviewForecast = useMemo(() => computeReviewForecast(course, progress, 7), [course, progress]);
  const maxForecastDue = Math.max(4, ...reviewForecast.map((d) => d.totalDue));
  const totalWeekDue = reviewForecast.reduce((acc, d) => acc + d.totalDue, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-2xl bg-surface border border-line-subtle p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-semibold text-ink inline-flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4 text-axiom" />
            <span>{t.reviewForecastTitle}</span>
          </h2>
          {reviewForecast[0]?.totalDue > 0 && (
            <button
              type="button"
              onClick={() => {
                if (
                  reviewForecast[0].exercisesDue === 0 &&
                  reviewForecast[0].flashcardsDue > 0 &&
                  onOpenFlashcards
                ) {
                  onOpenFlashcards();
                } else {
                  onStartReviewQueue();
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-danger/12 hover:bg-danger/20 border border-danger/30 text-[11px] font-semibold text-danger transition inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>
                {reviewForecast[0].totalDue} {t.forecastTodayLabel}
              </span>
            </button>
          )}
        </div>

        {totalWeekDue === 0 ? (
          <p className="text-xs text-ink-muted py-4">{t.reviewForecastEmpty}</p>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
              {reviewForecast.map((day) => {
                const exH = Math.round((day.exercisesDue / maxForecastDue) * 68);
                const fcH = Math.round((day.flashcardsDue / maxForecastDue) * 68);
                return (
                  <div
                    key={day.dateKey}
                    className="flex flex-col items-center gap-1"
                    title={`${day.dayOffset === 0 ? t.forecastTodayLabel : day.label}: ${day.exercisesDue} ${t.forecastExercisesLabel}, ${day.flashcardsDue} ${t.forecastFlashcardsLabel}`}
                  >
                    <span className="text-[10px] font-mono text-ink-muted">
                      {day.totalDue > 0 ? day.totalDue : ''}
                    </span>
                    <div className="w-full max-w-[24px] h-[72px] flex flex-col justify-end rounded-md bg-subtle overflow-hidden border border-line-subtle">
                      {day.flashcardsDue > 0 && (
                        <div className="w-full bg-amber-400/85" style={{ height: `${Math.max(4, fcH)}px` }} />
                      )}
                      {day.exercisesDue > 0 && (
                        <div
                          className={`w-full ${day.dayOffset === 0 ? 'bg-rose-400/90' : 'bg-sky-400/85'}`}
                          style={{ height: `${Math.max(4, exH)}px` }}
                        />
                      )}
                    </div>
                    <span className={`text-[10px] font-mono ${day.dayOffset === 0 ? 'text-danger font-semibold' : 'text-ink-muted'}`}>
                      {day.dayOffset === 0 ? t.forecastTodayShort : day.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-sky-400/85" />
                {t.forecastExercisesLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-amber-400/85" />
                {t.forecastFlashcardsLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-surface border border-line-subtle p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-subtle p-0.5 border border-line-subtle">
            <button
              type="button"
              onClick={() => setInsightsTab('activity')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                insightsTab === 'activity'
                  ? 'bg-elevated text-ink font-semibold shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.activityChartTitle}
            </button>
            <button
              type="button"
              onClick={() => setInsightsTab('exams')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                insightsTab === 'exams'
                  ? 'bg-elevated text-ink font-semibold shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.examHistoryTitle}
              {progress.examHistory.length > 0 && (
                <span className="ml-1 font-mono text-[10px] text-ink-muted">
                  ({progress.examHistory.length})
                </span>
              )}
            </button>
          </div>
        </div>

        {insightsTab === 'activity' ? (
          <svg viewBox="0 0 280 110" className="w-full h-32" role="img" aria-label={t.activityChartTitle}>
            {recentDays.map((day, idx) => {
              const barH = Math.max(3, Math.round((day.xp / maxDailyXp) * 78));
              const x = idx * 20 + 2;
              const y = 88 - barH;
              return (
                <g key={day.key}>
                  <rect
                    x={x}
                    y={y}
                    width={14}
                    height={barH}
                    rx={3}
                    fill={day.xp > 0 ? 'rgb(var(--accent-brand))' : 'rgb(var(--border-default))'}
                    opacity={day.xp > 0 ? 0.88 : 0.55}
                  >
                    <title>{`${day.key}: ${day.xp} XP (${day.solved} ${t.solvedBadge})`}</title>
                  </rect>
                  {idx % 3 === 0 && (
                    <text x={x + 7} y={104} textAnchor="middle" fill="rgb(var(--text-muted))" fontSize={8}>
                      {day.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        ) : progress.examHistory.length === 0 ? (
          <p className="text-xs text-ink-muted py-6">{t.noExamHistory}</p>
        ) : (
          <div className="divide-y divide-line-subtle max-h-44 overflow-y-auto pr-1">
            {[...progress.examHistory].reverse().slice(0, 8).map((entry, idx) => {
              const pct = Math.round((entry.correct / Math.max(1, entry.total)) * 100);
              return (
                <div key={`${entry.timestamp}-${idx}`} className="flex items-center justify-between text-xs py-2">
                  <span className="font-medium text-ink inline-flex items-center gap-1.5">
                    {entry.mode === 'mastery' ? (
                      <Award className="w-3.5 h-3.5 text-brand" />
                    ) : (
                      <FileCheck className="w-3.5 h-3.5 text-axiom" />
                    )}
                    <span>
                      {entry.correct}/{entry.total} ({pct}%)
                    </span>
                    {typeof entry.swissGrade === 'number' && (
                      <span className="text-success font-mono">· {entry.swissGrade.toFixed(2)}</span>
                    )}
                  </span>
                  <span className="font-mono text-ink-muted">+{entry.xpEarned} XP</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
