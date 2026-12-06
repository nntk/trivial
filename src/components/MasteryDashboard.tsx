import { useMemo, useState } from 'react';
import { Bell, BellOff, CalendarClock, FileText } from 'lucide-react';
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
import type { ReminderPermissionStatus, StudyReminderConfig } from '../utils/pwa';
import { getHighestUnlockedStageIndex } from '../utils/progress';
import { TheoremGraph } from './TheoremGraph';
import { StudySheetModal } from './StudySheetModal';

export interface MasteryDashboardProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  progress: CourseProgressState;
  locale: Locale;
  t: Record<string, string>;
  onStartReviewQueue: () => void;
  onStartMasteryChallenge: () => void;
  onPracticeStage: (stageId: string) => void;
  onGoToAtelier: () => void;
  onFightBoss: (bossId: string) => void;
  onInspectCard: (cardId: string) => void;
  onOpenAiTutor: (prompt?: string) => void;
  onLoadIntoAtelier?: (inputA: string, inputB?: string) => void;
  recentlyUnlockedId?: string | null;
  reminderConfig?: StudyReminderConfig;
  reminderStatus?: ReminderPermissionStatus | null;
  onUpdateReminderConfig?: (next: StudyReminderConfig) => void;
}

function getSealMeta(seal: MasterySeal, t: Record<string, string>) {
  switch (seal) {
    case 'qed_master':
      return {
        label: t.sealQedMaster,
        icon: '👑',
        cls: 'bg-amber-500/20 text-amber-200 border-amber-400/60 shadow-amber-500/20'
      };
    case 'magister':
      return {
        label: t.sealMagister,
        icon: '🏆',
        cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
      };
    case 'scholar':
      return {
        label: t.sealScholar,
        icon: '🎓',
        cls: 'bg-sky-500/20 text-sky-200 border-sky-400/50'
      };
    case 'apprentice':
      return {
        label: t.sealApprentice,
        icon: '📐',
        cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
      };
    default:
      return {
        label: t.sealNovice,
        icon: '✦',
        cls: 'bg-slate-800 text-slate-300 border-slate-700'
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
  onPracticeStage,
  onGoToAtelier,
  onFightBoss,
  onInspectCard,
  onOpenAiTutor,
  onLoadIntoAtelier,
  recentlyUnlockedId,
  reminderConfig,
  reminderStatus,
  onUpdateReminderConfig
}: MasteryDashboardProps) {
  const [subTab, setSubTab] = useState<'overview' | 'graph'>('overview');
  const [showStudySheet, setShowStudySheet] = useState(false);

  const summary = useMemo(
    () => computeCourseMasterySummary(course, progress),
    [course, progress]
  );

  const unlockedSet = useMemo(() => new Set(progress.unlockedIds), [progress.unlockedIds]);
  const solvedSet = useMemo(() => new Set(progress.solvedExerciseIds), [progress.solvedExerciseIds]);
  const highestUnlockedStageIndex = useMemo(
    () => getHighestUnlockedStageIndex(course, progress.unlockedIds, progress.sandboxMode),
    [course, progress.unlockedIds, progress.sandboxMode]
  );
  const sealMeta = getSealMeta(summary.seal, t);
  const multiplier = getComboMultiplier(progress.comboStreak);

  // Build 14-day daily XP bar data
  const recentDays = useMemo(() => {
    const out: Array<{ key: string; label: string; xp: number; solved: number }> = [];
    const now = Date.now();
    for (let i = 13; i >= 0; i--) {
      const ts = now - i * 24 * 60 * 60 * 1000;
      const key = getTodayKey(ts);
      const d = new Date(ts);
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
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - summary.overallPct / 100);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 space-y-5 pb-14">
      {/* Header + Sub-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-100">
            📊 {t.progressTab} — {getLocalizedText(course.title, locale)}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{t.progressSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowStudySheet(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/45 transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t.studySheetBtn}</span>
          </button>

          <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-slate-800">
            <button
              onClick={() => setSubTab('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                subTab === 'overview'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              📈 {t.masteryOverviewTab}
            </button>
            <button
              onClick={() => setSubTab('graph')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                subTab === 'graph'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🕸 {t.constellationTab}
            </button>
          </div>
        </div>
      </div>

      {subTab === 'graph' ? (
        <TheoremGraph
          course={course}
          cardMap={cardMap}
          unlockedSet={unlockedSet}
          solvedSet={solvedSet}
          masteryMap={progress.exerciseMastery}
          sandboxMode={progress.sandboxMode}
          highestUnlockedStageIndex={highestUnlockedStageIndex}
          locale={locale}
          t={t}
          onInspectCard={onInspectCard}
          onPracticeStage={onPracticeStage}
          onLoadIntoAtelier={onLoadIntoAtelier}
          recentlyUnlockedId={recentlyUnlockedId}
        />
      ) : (
        <div className="space-y-5">
          {/* Hero Summary Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Course Mastery Ring + Swiss Grade */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex items-center gap-5">
              <div className="relative w-28 h-28 shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="rgb(var(--border-default))"
                    strokeWidth="9"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={summary.overallPct >= 85 ? '#fbbf24' : '#10b981'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-slate-100">{summary.overallPct}%</span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    {t.masteryLabel}
                  </span>
                </div>
              </div>

              <div className="space-y-2 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${sealMeta.cls}`}
                >
                  <span>{sealMeta.icon}</span>
                  <span>{sealMeta.label}</span>
                </span>
                <div className="text-xs text-slate-400">
                  {t.readinessGradeLabel}:{' '}
                  <span className="text-base font-black text-amber-300 font-mono">
                    {summary.swissGrade.toFixed(2)} / 6.00
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {t.theoremsShort}: {summary.theoremDone}/{summary.theoremTotal} ·{' '}
                  {t.bossesTab}: {summary.bossDone}/{summary.bossTotal}
                </div>
              </div>
            </div>

            {/* XP, Combo & Review Queue Card */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                    {t.totalXpLabel}
                  </div>
                  <div className="text-3xl font-black text-amber-300 font-mono">
                    {progress.xp.toLocaleString()} XP
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                    {t.comboStreakLabel}
                  </div>
                  <div className="text-lg font-black text-emerald-300 font-mono">
                    🔥 {progress.comboStreak} ({multiplier}×)
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {t.bestComboLabel}: {progress.bestCombo}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={onStartMasteryChallenge}
                  className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500/25 to-emerald-500/25 hover:from-amber-500/35 hover:to-emerald-500/35 border border-amber-400/45 text-amber-200 text-xs font-bold transition"
                >
                  👑 {t.masteryChallengeTab}
                </button>
                {summary.dueCount > 0 && (
                  <button
                    onClick={onStartReviewQueue}
                    className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-rose-200 text-xs font-bold transition"
                  >
                    ↻ {summary.dueCount} {t.dueShort}
                  </button>
                )}
              </div>
            </div>

            {/* Recommended Next Action */}
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/35 border border-sky-500/35 p-5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider font-bold text-sky-300">
                  ✦ {t.recommendedNextTitle}
                </div>
                <p className="text-sm font-semibold text-slate-100 leading-snug">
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

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const rec = summary.recommendedNext;
                    if (rec.kind === 'review_due') onStartReviewQueue();
                    else if (rec.kind === 'mastery_challenge') onStartMasteryChallenge();
                    else if (rec.kind === 'practice_stage') onPracticeStage(rec.stage.id);
                    else if (rec.kind === 'fight_boss') onFightBoss(rec.bossId);
                    else onGoToAtelier();
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition"
                >
                  {t.startNowBtn} →
                </button>
                <button
                  onClick={() => onOpenAiTutor(t.aiQuizWeakSpotsPrompt)}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold transition"
                  title={t.aiTutorTitle}
                >
                  ✨ AI
                </button>
              </div>
            </div>
          </div>

          {/* 5-Level Exercise Mastery Distribution Bar */}
          <div className="rounded-2xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs uppercase tracking-wider font-bold text-slate-300">
                {t.skillDistributionTitle} ({summary.exerciseTotal})
              </h2>
              <span className="text-xs font-mono text-amber-300">
                {summary.exercisePointsEarned.toLocaleString()} /{' '}
                {summary.exercisePointsMax.toLocaleString()} {t.masteryPtsShort}
              </span>
            </div>

            <div className="h-3.5 rounded-full bg-slate-800 overflow-hidden flex">
              {(
                [
                  { key: 'mastered', color: 'bg-amber-400' },
                  { key: 'proficient', color: 'bg-emerald-500' },
                  { key: 'familiar', color: 'bg-sky-500' },
                  { key: 'attempted', color: 'bg-rose-500' },
                  { key: 'not_started', color: 'bg-slate-700/70' }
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

            <div className="flex flex-wrap gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                {t.masteryMastered}: <b>{summary.levelCounts.mastered}</b>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                {t.masteryProficient}: <b>{summary.levelCounts.proficient}</b>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                {t.masteryFamiliar}: <b>{summary.levelCounts.familiar}</b>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                {t.masteryAttempted}: <b>{summary.levelCounts.attempted}</b>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
                {t.masteryNotStarted}: <b>{summary.levelCounts.not_started}</b>
              </span>
            </div>
          </div>

          {/* Chapter-by-Chapter Mastery Bars + Activity Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Chapter Mastery Breakdown (2 cols) */}
            <div className="lg:col-span-2 rounded-2xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
              <h2 className="text-xs uppercase tracking-wider font-bold text-slate-300">
                {t.chapterMasteryTitle}
              </h2>
              <div className="space-y-2.5">
                {summary.chapterStats.map((ch) => {
                  const totalEx = Math.max(1, ch.exercisesTotal);
                  return (
                    <div
                      key={ch.stage.id}
                      className="rounded-xl bg-slate-950/60 border border-slate-800/90 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-slate-100 truncate">
                            {getLocalizedText(ch.stage.label, locale)}
                          </span>
                          {ch.dueCount > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              ↻ {ch.dueCount}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono text-slate-400">
                            ★ {ch.theoremsDone}/{ch.theoremsTotal}
                          </span>
                          <span className="text-xs font-black font-mono text-amber-300 w-10 text-right">
                            {ch.masteryPct}%
                          </span>
                          <button
                            onClick={() => onPracticeStage(ch.stage.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-semibold border border-slate-700 transition"
                          >
                            {t.practiceChapterBtn}
                          </button>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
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

            {/* 7-Day Review Schedule, 14-Day XP Activity & Exam History (1 col) */}
            <div className="space-y-4">
              {/* 7-Day Spaced-Repetition Forecast & Reminder Card */}
              <div className="rounded-2xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs uppercase tracking-wider font-bold text-slate-300 inline-flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-sky-300" />
                    <span>{t.reviewForecastTitle}</span>
                  </h2>
                  {reviewForecast[0]?.totalDue > 0 && (
                    <button
                      onClick={onStartReviewQueue}
                      className="px-2 py-0.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-[11px] font-semibold text-rose-200 transition"
                    >
                      ↻ {reviewForecast[0].totalDue} {t.forecastTodayLabel}
                    </button>
                  )}
                </div>

                {totalWeekDue === 0 ? (
                  <p className="text-xs text-slate-400">{t.reviewForecastEmpty}</p>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-7 gap-1.5 items-end h-24 pt-2">
                      {reviewForecast.map((day) => {
                        const exH = Math.round((day.exercisesDue / maxForecastDue) * 64);
                        const fcH = Math.round((day.flashcardsDue / maxForecastDue) * 64);
                        return (
                          <div
                            key={day.dateKey}
                            className="flex flex-col items-center gap-1"
                            title={`${day.dayOffset === 0 ? t.forecastTodayLabel : day.label}: ${day.exercisesDue} ${t.forecastExercisesLabel}, ${day.flashcardsDue} ${t.forecastFlashcardsLabel}`}
                          >
                            <span className="text-[10px] font-mono text-slate-400">
                              {day.totalDue > 0 ? day.totalDue : ''}
                            </span>
                            <div className="w-full max-w-[22px] h-16 flex flex-col justify-end rounded-md bg-slate-950/70 overflow-hidden border border-slate-800/80">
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
                                day.dayOffset === 0 ? 'text-rose-300 font-bold' : 'text-slate-500'
                              }`}
                            >
                              {day.dayOffset === 0 ? t.forecastTodayShort : day.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-sm bg-sky-400/85" />
                        {t.forecastExercisesLabel}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-sm bg-amber-400/85" />
                        {t.forecastFlashcardsLabel}
                      </span>
                    </div>
                  </div>
                )}

                {reminderConfig && onUpdateReminderConfig && (
                  <div className="pt-2.5 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateReminderConfig({
                            ...reminderConfig,
                            enabled: !reminderConfig.enabled
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                          reminderConfig.enabled
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-950/70 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {reminderConfig.enabled ? (
                          <Bell className="w-3.5 h-3.5" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5" />
                        )}
                        <span>{t.studyReminderToggle}</span>
                      </button>

                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{t.studyReminderTimeLabel}</span>
                        <select
                          value={reminderConfig.hour}
                          onChange={(e) =>
                            onUpdateReminderConfig({
                              ...reminderConfig,
                              hour: Number(e.target.value)
                            })
                          }
                          className="rounded-md bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-400"
                        >
                          {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}:00
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {reminderConfig.enabled && (
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {reminderStatus === 'denied'
                          ? t.studyReminderDeniedHint
                          : reminderStatus === 'badge_only'
                          ? t.studyReminderBadgeOnlyHint
                          : t.studyReminderActiveHint}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
                <h2 className="text-xs uppercase tracking-wider font-bold text-slate-300">
                  {t.activityChartTitle}
                </h2>
                <svg viewBox="0 0 280 110" className="w-full h-28">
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
                          fill={day.xp > 0 ? '#f59e0b' : 'rgb(var(--border-default))'}
                          opacity={day.xp > 0 ? 0.9 : 0.65}
                        >
                          <title>{`${day.key}: ${day.xp} XP (${day.solved} ${t.solvedBadge})`}</title>
                        </rect>
                        {idx % 3 === 0 && (
                          <text
                            x={x + 7}
                            y={104}
                            textAnchor="middle"
                            fill="#64748b"
                            fontSize={8}
                          >
                            {day.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="rounded-2xl bg-slate-900/85 border border-slate-800 p-4 space-y-2.5">
                <h2 className="text-xs uppercase tracking-wider font-bold text-slate-300">
                  {t.examHistoryTitle}
                </h2>
                {progress.examHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">{t.noExamHistory}</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {[...progress.examHistory].reverse().slice(0, 8).map((entry, idx) => {
                      const pct = Math.round((entry.correct / Math.max(1, entry.total)) * 100);
                      return (
                        <div
                          key={`${entry.timestamp}-${idx}`}
                          className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800"
                        >
                          <span className="font-semibold text-slate-200">
                            {entry.mode === 'mastery' ? '👑' : '📝'} {entry.correct}/{entry.total} ({pct}%)
                            {typeof entry.swissGrade === 'number' && (
                              <span className="ml-1.5 text-emerald-300 font-mono">
                                · {entry.swissGrade.toFixed(2)}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-amber-300">+{entry.xpEarned} XP</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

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
