import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CalendarClock,
  Compass,
  Crown,
  FileCheck,
  FileText,
  Flame,
  GraduationCap,
  Lock,
  RotateCcw,
  Sparkles,
  Trophy
} from 'lucide-react';
import type {
  CourseData,
  CourseProgressState,
  Locale,
  MasterySeal,
  MathCard
} from '../types';
import { getLocalizedText } from '../utils/helpers';
import {
  computeCourseMasterySummary,
  computeReviewForecast,
  getComboMultiplier,
  getTodayKey
} from '../utils/mastery';
import { buildTodaySessionQueue } from '../utils/studyCoach';
import { MisconceptionLedgerCard } from './coach/MisconceptionLedgerCard';
import { StudySheetModal } from './StudySheetModal';

const TodaySessionRunner = lazy(() =>
  import('./coach/TodaySessionRunner').then((m) => ({ default: m.TodaySessionRunner }))
);

export interface MasteryDashboardProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  progress: CourseProgressState;
  locale: Locale;
  t: Record<string, string>;
  onStartReviewQueue: () => void;
  onStartMasteryChallenge: () => void;
  onOpenFlashcards?: () => void;
  onOpenCounterexamples?: () => void;
  onStartTodaySession?: () => void;
  onSetSemesterWeek?: (week: number | null) => void;
  onPracticeStage: (stageId: string) => void;
  onGoToAtelier: () => void;
  onOpenConstellation?: () => void;
  onFightBoss: (bossId: string) => void;
  onInspectCard: (cardId: string) => void;
  onOpenAiTutor: (prompt?: string) => void;
}

function getSealMeta(seal: MasterySeal, t: Record<string, string>) {
  switch (seal) {
    case 'qed_master':
      return {
        label: t.sealQedMaster,
        Icon: Crown,
        cls: 'bg-brand/15 text-brand-text border-brand/35'
      };
    case 'magister':
      return {
        label: t.sealMagister,
        Icon: Trophy,
        cls: 'bg-success/15 text-success border-success/35'
      };
    case 'scholar':
      return {
        label: t.sealScholar,
        Icon: GraduationCap,
        cls: 'bg-axiom/15 text-axiom border-axiom/35'
      };
    case 'apprentice':
      return {
        label: t.sealApprentice,
        Icon: Compass,
        cls: 'bg-subtle text-ink-secondary border-line'
      };
    default:
      return {
        label: t.sealNovice,
        Icon: Sparkles,
        cls: 'bg-subtle text-ink-muted border-line-subtle'
      };
  }
}

export function MasteryDashboard({
  course,
  cardMap,
  progress,
  locale,
  t,
  onStartReviewQueue,
  onStartMasteryChallenge,
  onOpenFlashcards,
  onOpenCounterexamples,
  onStartTodaySession,
  onSetSemesterWeek,
  onPracticeStage,
  onGoToAtelier,
  onOpenConstellation,
  onFightBoss,
  onInspectCard,
  onOpenAiTutor
}: MasteryDashboardProps) {
  const [insightsTab, setInsightsTab] = useState<'activity' | 'exams'>('activity');
  const [showStudySheet, setShowStudySheet] = useState(false);
  const [showSessionRunner, setShowSessionRunner] = useState(false);

  const summary = useMemo(
    () => computeCourseMasterySummary(course, progress),
    [course, progress]
  );

  const todayPlan = useMemo(
    () =>
      buildTodaySessionQueue({
        course,
        progress,
        locale,
        semesterWeek: progress.semesterWeek ?? null
      }),
    [course, progress, locale]
  );

  const sealMeta = getSealMeta(summary.seal, t);
  const SealIcon = sealMeta.Icon;
  const multiplier = getComboMultiplier(progress.comboStreak);

  // Build 14-day daily XP bar data using local calendar dates (DST-safe across 23h/25h transitions)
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
      out.push({
        key,
        label: `${d.getDate()}.${d.getMonth() + 1}`,
        xp: entry.xp,
        solved: entry.solved
      });
    }
    return out;
  }, [progress.dailyActivity]);

  const maxDailyXp = Math.max(50, ...recentDays.map((d) => d.xp));

  // Build 7-day spaced-repetition forecast (Exercises + Flashcards)
  const reviewForecast = useMemo(
    () => computeReviewForecast(course, progress, 7),
    [course, progress]
  );
  const maxForecastDue = Math.max(4, ...reviewForecast.map((d) => d.totalDue));
  const totalWeekDue = reviewForecast.reduce((acc, d) => acc + d.totalDue, 0);

  // SVG Ring metrics
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - summary.overallPct / 100);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-5 space-y-5 pb-14">
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="text-lg sm:text-xl font-display font-bold text-ink inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-brand shrink-0" />
            <span>{t.progressTab}</span>
          </h1>
          <span className="text-xs sm:text-sm text-ink-muted truncate hidden sm:inline">
            · {getLocalizedText(course.title, locale)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSetSemesterWeek && (
            <select
              aria-label={t.semesterWeekLabel || 'Semester Week'}
              value={progress.semesterWeek ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                onSetSemesterWeek(v === '' ? null : Number(v));
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-surface text-ink border border-line-subtle focus:outline-none focus:border-brand/60"
            >
              <option value="">{t.allWeeksOption || 'All Weeks (1–14)'}</option>
              {Array.from({ length: 14 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  {(t.semesterWeekShort || 'Week')} {w}
                </option>
              ))}
            </select>
          )}
          {onOpenConstellation && (
            <button
              type="button"
              onClick={onOpenConstellation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-surface hover:bg-elevated text-ink-secondary hover:text-ink border border-line-subtle hover:border-line transition"
            >
              <Compass className="w-3.5 h-3.5 text-axiom" />
              <span>{t.constellationNavTab}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowStudySheet(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-surface hover:bg-elevated text-ink border border-line-subtle hover:border-line transition"
          >
            <FileText className="w-3.5 h-3.5 text-brand" />
            <span>{t.studySheetBtn}</span>
          </button>
        </div>
      </div>

      {/* BAND 1: Readiness Overview (3 cols) + Recommended Next Step (2 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Unified Course Readiness & Metrics */}
        <div className="lg:col-span-3 rounded-2xl bg-surface border border-line-subtle p-5 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative w-24 h-24 shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgb(var(--border-default))"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={summary.overallPct >= 85 ? 'rgb(var(--accent-brand))' : 'rgb(var(--accent-success))'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-ink tabular-nums">{summary.overallPct}%</span>
              <span className="text-[10px] text-ink-muted">{t.masteryLabel}</span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${sealMeta.cls}`}
              >
                <SealIcon className="w-3.5 h-3.5" />
                <span>{sealMeta.label}</span>
              </span>
              <div className="text-xs text-ink-muted">
                {t.readinessGradeLabel}:{' '}
                <span className="text-sm font-bold text-ink font-mono">
                  {summary.swissGrade.toFixed(2)} / 6.00
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line-subtle">
              <div>
                <div className="text-[10px] text-ink-muted">{t.totalXpLabel}</div>
                <div className="text-sm font-semibold text-ink font-mono tabular-nums">
                  {progress.xp.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">{t.comboStreakLabel}</div>
                <div className="text-sm font-semibold text-ink font-mono inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-brand" />
                  <span>{progress.comboStreak}</span>
                  {multiplier > 1 && (
                    <span className="text-[11px] text-success">({multiplier}×)</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">{t.theoremsShort}</div>
                <div className="text-sm font-semibold text-ink font-mono">
                  {summary.theoremDone}/{summary.theoremTotal}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">{t.bossesTab}</div>
                <div className="text-sm font-semibold text-ink font-mono">
                  {summary.bossDone}/{summary.bossTotal}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Single Clear Recommended Next Step */}
        <div className="lg:col-span-2 rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-ink-muted inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>{t.recommendedNextTitle}</span>
            </div>
            <p className="text-sm font-semibold text-ink leading-snug">
              {summary.recommendedNext.kind === 'review_due' &&
                `${summary.recommendedNext.count} ${t.recReviewDue}`}
              {summary.recommendedNext.kind === 'mastery_challenge' &&
                `${t.recMasteryChallenge} (${summary.recommendedNext.count})`}
              {summary.recommendedNext.kind === 'unlock_theorems' &&
                `${getLocalizedText(summary.recommendedNext.stage.shortTitle, locale)}: ${summary.recommendedNext.remaining} ${t.recUnlockTheorems}`}
              {summary.recommendedNext.kind === 'practice_stage' &&
                `${getLocalizedText(summary.recommendedNext.stage.shortTitle, locale)}: ${summary.recommendedNext.remaining} ${t.exercisesTab}`}
              {summary.recommendedNext.kind === 'fight_boss' && t.recFightBoss}
              {summary.recommendedNext.kind === 'all_mastered' && t.recAllMastered}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {todayPlan.items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (onStartTodaySession) onStartTodaySession();
                  else setShowSessionRunner(true);
                }}
                className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-axiom/15 hover:bg-axiom/25 border border-axiom/35 text-axiom text-xs font-semibold transition inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {t.todaySessionTitle || "Today's Session"} ({todayPlan.items.length})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const rec = summary.recommendedNext;
                if (rec.kind === 'review_due') onStartReviewQueue();
                else if (rec.kind === 'mastery_challenge') onStartMasteryChallenge();
                else if (rec.kind === 'practice_stage') onPracticeStage(rec.stage.id);
                else if (rec.kind === 'fight_boss') onFightBoss(rec.bossId);
                else onGoToAtelier();
              }}
              className="flex-1 py-2 px-3.5 rounded-xl bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition inline-flex items-center justify-center gap-1.5"
            >
              <span>{t.startNowBtn}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAiTutor(t.aiQuizWeakSpotsPrompt)}
              className="py-2 px-3 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-xs font-medium transition inline-flex items-center gap-1.5"
              title={t.aiTutorTitle}
            >
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>AI</span>
            </button>
          </div>
        </div>
      </div>

      {/* Misconception Ledger (Study Coach) */}
      <MisconceptionLedgerCard
        course={course}
        progress={progress}
        t={t}
        onTrainWeakness={(target) => {
          if (target.kind === 'counterexample') {
            onOpenCounterexamples?.();
          } else {
            const ex = course.exercises.find((e) => e.id === target.id);
            if (ex) onPracticeStage(ex.stageId);
            else onStartReviewQueue();
          }
        }}
      />

      {showSessionRunner && (
        <Suspense fallback={null}>
          <TodaySessionRunner
            plan={todayPlan}
            course={course}
            cardMap={cardMap}
            locale={locale}
            t={t}
            onOpenFlashcards={() => onOpenFlashcards?.()}
            onOpenCounterexamples={() => onOpenCounterexamples?.()}
            onOpenExercise={(stageId) => onPracticeStage(stageId)}
            onInspectCard={onInspectCard}
            onClose={() => setShowSessionRunner(false)}
          />
        </Suspense>
      )}

      {/* BAND 2: Mastery by Chapter + Integrated Skill Distribution */}
      <div className="rounded-2xl bg-surface border border-line-subtle overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-line-subtle space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              {t.chapterMasteryTitle}
            </h2>
            <span className="text-xs font-mono text-ink-muted">
              {summary.exercisePointsEarned.toLocaleString()} /{' '}
              {summary.exercisePointsMax.toLocaleString()} {t.masteryPtsShort}
            </span>
          </div>

          {/* Slim Integrated 5-Level Distribution Bar */}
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
              const pct = (count / Math.max(1, summary.exerciseTotal)) * 100;
              return (
                <div
                  key={seg.key}
                  className={`${seg.color} h-full transition-all duration-500`}
                  style={{ width: `${pct}%` }}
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

        {/* Flat Divided Chapter Rows */}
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
                  <div
                    className="bg-amber-400 h-full"
                    style={{ width: `${(ch.levelCounts.mastered / totalEx) * 100}%` }}
                  />
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${(ch.levelCounts.proficient / totalEx) * 100}%` }}
                  />
                  <div
                    className="bg-sky-500 h-full"
                    style={{ width: `${(ch.levelCounts.familiar / totalEx) * 100}%` }}
                  />
                  <div
                    className="bg-rose-500 h-full"
                    style={{ width: `${(ch.levelCounts.attempted / totalEx) * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BAND 3: Review Forecast (Left) + Tabbed Activity & Exam History (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 7-Day Review Forecast */}
        <div className="rounded-2xl bg-surface border border-line-subtle p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-semibold text-ink inline-flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-axiom" />
              <span>{t.reviewForecastTitle}</span>
            </h2>
            {reviewForecast[0]?.totalDue > 0 && (
              <button
                type="button"
                onClick={onStartReviewQueue}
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
                          <div
                            className="w-full bg-amber-400/85"
                            style={{ height: `${Math.max(4, fcH)}px` }}
                          />
                        )}
                        {day.exercisesDue > 0 && (
                          <div
                            className={`w-full ${day.dayOffset === 0 ? 'bg-rose-400/90' : 'bg-sky-400/85'}`}
                            style={{ height: `${Math.max(4, exH)}px` }}
                          />
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-mono ${
                          day.dayOffset === 0 ? 'text-danger font-semibold' : 'text-ink-muted'
                        }`}
                      >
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

        {/* Tabbed 14-Day Activity & Exam History */}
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
            <svg
              viewBox="0 0 280 110"
              className="w-full h-32"
              role="img"
              aria-label={t.activityChartTitle}
            >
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
                      <text
                        x={x + 7}
                        y={104}
                        textAnchor="middle"
                        fill="rgb(var(--text-muted))"
                        fontSize={8}
                      >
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
                  <div
                    key={`${entry.timestamp}-${idx}`}
                    className="flex items-center justify-between text-xs py-2"
                  >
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
                        <span className="text-success font-mono">
                          · {entry.swissGrade.toFixed(2)}
                        </span>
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

      {showStudySheet && (
        <StudySheetModal
          isOpen={showStudySheet}
          course={course}
          cardMap={cardMap}
          progress={progress}
          locale={locale}
          t={t}
          onClose={() => setShowStudySheet(false)}
        />
      )}
    </div>
  );
}
