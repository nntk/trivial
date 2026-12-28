import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Compass,
  Crown,
  FileText,
  Flame,
  GraduationCap,
  Sparkles,
  Trophy
} from 'lucide-react';
import type { CourseData, CourseProgressState, Locale, MasterySeal, MathCard } from '../types';
import { getLocalizedText } from '../utils/helpers';
import { computeCourseMasterySummary, getComboMultiplier } from '../utils/mastery';
import { buildTodaySessionQueue } from '../utils/studyCoach';
import { MisconceptionLedgerCard } from './coach/MisconceptionLedgerCard';
import { StudySheetModal } from './StudySheetModal';
import { ChapterMasteryCard, ReviewInsightsGrid } from './progress/DashboardPanels';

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
      return { label: t.sealQedMaster, Icon: Crown, cls: 'bg-brand/15 text-brand-text border-brand/35' };
    case 'magister':
      return { label: t.sealMagister, Icon: Trophy, cls: 'bg-success/15 text-success border-success/35' };
    case 'scholar':
      return { label: t.sealScholar, Icon: GraduationCap, cls: 'bg-axiom/15 text-axiom border-axiom/35' };
    case 'apprentice':
      return { label: t.sealApprentice, Icon: Compass, cls: 'bg-subtle text-ink-secondary border-line' };
    default:
      return { label: t.sealNovice, Icon: Sparkles, cls: 'bg-subtle text-ink-muted border-line-subtle' };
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
  const [showStudySheet, setShowStudySheet] = useState(false);
  const [showSessionRunner, setShowSessionRunner] = useState(false);

  const summary = useMemo(() => computeCourseMasterySummary(course, progress), [course, progress]);
  const todayPlan = useMemo(
    () => buildTodaySessionQueue({ course, progress, locale, semesterWeek: progress.semesterWeek ?? null }),
    [course, progress, locale]
  );

  const sealMeta = getSealMeta(summary.seal, t);
  const SealIcon = sealMeta.Icon;
  const multiplier = getComboMultiplier(progress.comboStreak);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - summary.overallPct / 100);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-5 space-y-5 pb-14">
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
              onChange={(e) => onSetSemesterWeek(e.target.value === '' ? null : Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-surface text-ink border border-line-subtle focus:outline-none focus:border-brand/60"
            >
              <option value="">{t.allWeeksOption || 'All Weeks (1–14)'}</option>
              {Array.from({ length: 14 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  {t.semesterWeekShort || 'Week'} {w}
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

      {/* Readiness Overview + Recommended Next Step */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 rounded-2xl bg-surface border border-line-subtle p-5 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative w-24 h-24 shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r={radius} fill="none" stroke="rgb(var(--border-default))" strokeWidth="8" />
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
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${sealMeta.cls}`}>
                <SealIcon className="w-3.5 h-3.5" />
                <span>{sealMeta.label}</span>
              </span>
              <div className="text-xs text-ink-muted">
                {t.readinessGradeLabel}:{' '}
                <span className="text-sm font-bold text-ink font-mono">{summary.swissGrade.toFixed(2)} / 6.00</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line-subtle">
              <div>
                <div className="text-[10px] text-ink-muted">{t.totalXpLabel}</div>
                <div className="text-sm font-semibold text-ink font-mono tabular-nums">{progress.xp.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">{t.comboStreakLabel}</div>
                <div className="text-sm font-semibold text-ink font-mono inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-brand" />
                  <span>{progress.comboStreak}</span>
                  {multiplier > 1 && <span className="text-[11px] text-success">({multiplier}×)</span>}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">{t.theoremsShort}</div>
                <div className="text-sm font-semibold text-ink font-mono">{summary.theoremDone}/{summary.theoremTotal}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">{t.bossesTab}</div>
                <div className="text-sm font-semibold text-ink font-mono">{summary.bossDone}/{summary.bossTotal}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-ink-muted inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>{t.recommendedNextTitle}</span>
            </div>
            <p className="text-sm font-semibold text-ink leading-snug">
              {summary.recommendedNext.kind === 'review_due' && `${summary.recommendedNext.count} ${t.recReviewDue}`}
              {summary.recommendedNext.kind === 'mastery_challenge' && `${t.recMasteryChallenge} (${summary.recommendedNext.count})`}
              {summary.recommendedNext.kind === 'unlock_theorems' && `${getLocalizedText(summary.recommendedNext.stage.shortTitle, locale)}: ${summary.recommendedNext.remaining} ${t.recUnlockTheorems}`}
              {summary.recommendedNext.kind === 'practice_stage' && `${getLocalizedText(summary.recommendedNext.stage.shortTitle, locale)}: ${summary.recommendedNext.remaining} ${t.exercisesTab}`}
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

      <MisconceptionLedgerCard
        course={course}
        progress={progress}
        t={t}
        onTrainWeakness={(target) => {
          if (target.kind === 'counterexample') onOpenCounterexamples?.();
          else {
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

      <ChapterMasteryCard summary={summary} locale={locale} t={t} onPracticeStage={onPracticeStage} />
      <ReviewInsightsGrid course={course} progress={progress} t={t} onStartReviewQueue={onStartReviewQueue} />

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
