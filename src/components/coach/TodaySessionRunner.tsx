import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trophy,
  X
} from 'lucide-react';
import type {
  CourseData,
  Locale,
  MathCard
} from '../../types';
import { getMisconceptionLabel, type SessionQueueItem, type TodaySessionPlan } from '../../utils/studyCoach';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import { MathText } from '../../utils/math';
import { ModalShell } from '../shared/ModalShell';
import type { UiTextMap } from '../../i18n';

export interface TodaySessionRunnerProps {
  plan: TodaySessionPlan;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  completedItemIds?: string[];
  locale: Locale;
  t: UiTextMap;
  onMarkItemCompleted?: (itemId: string) => void;
  onRefreshPlan?: () => void;
  onOpenFlashcards: (cardId?: string) => void;
  onOpenCounterexamples: (drillId?: string, hypId?: string) => void;
  onOpenExercise: (stageId: string, exerciseId?: string) => void;
  onInspectCard: (cardId: string) => void;
  onClose: () => void;
}

export function TodaySessionRunner({
  plan,
  course,
  cardMap,
  completedItemIds,
  locale,
  t,
  onMarkItemCompleted,
  onRefreshPlan,
  onOpenFlashcards,
  onOpenCounterexamples,
  onOpenExercise,
  onInspectCard,
  onClose
}: TodaySessionRunnerProps) {
  const [localCompleted, setLocalCompleted] = useState<string[]>([]);
  const completed = completedItemIds ?? localCompleted;

  const allItemsCompleted =
    plan.items.length === 0 || plan.items.every((it) => completed.includes(it.id));

  const [idx, setIdx] = useState<number>(() => {
    const firstPending = plan.items.findIndex((it) => !completed.includes(it.id));
    return firstPending === -1 ? 0 : firstPending;
  });
  const [showComplete, setShowComplete] = useState<boolean>(allItemsCompleted);

  const safeIdx = plan.items.length > 0 ? Math.min(idx, plan.items.length - 1) : 0;
  const item: SessionQueueItem | undefined = plan.items[safeIdx];
  const showingDone = showComplete || plan.items.length === 0 || !item;

  const markAndNext = () => {
    if (!item) return;
    if (!completed.includes(item.id)) {
      if (onMarkItemCompleted) {
        onMarkItemCompleted(item.id);
      } else {
        setLocalCompleted((prev) => [...prev, item.id]);
      }
    }
    const nextPending = plan.items.findIndex(
      (it, i) => i > safeIdx && !completed.includes(it.id) && it.id !== item.id
    );
    if (nextPending !== -1) {
      setIdx(nextPending);
      setShowComplete(false);
    } else {
      const anyEarlierPending = plan.items.findIndex(
        (it) => it.id !== item.id && !completed.includes(it.id)
      );
      if (anyEarlierPending !== -1) {
        setIdx(anyEarlierPending);
        setShowComplete(false);
      } else {
        setShowComplete(true);
      }
    }
  };

  const handleLaunchItem = (cur: SessionQueueItem) => {
    if (cur.kind === 'flashcard') {
      onOpenFlashcards(cur.cardId);
      onClose();
    } else if (cur.kind === 'prereq_card') {
      onMarkItemCompleted?.(cur.id);
      onClose();
      onInspectCard(cur.cardId);
    } else if (cur.kind === 'counterexample') {
      onOpenCounterexamples(cur.drillId, cur.hypId);
      onClose();
    } else {
      const ex = course.exercises.find((e) => e.id === cur.exerciseId);
      if (ex) {
        onOpenExercise(ex.stageId, ex.id);
        onClose();
      }
    }
  };

  return (
    <ModalShell
      open={true}
      onClose={onClose}
      ariaLabel={t.todaySessionTitle || "Today's Session"}
      backdropClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dialogClassName="w-full max-w-lg rounded-2xl bg-surface border border-brand/40 shadow-2xl p-5 space-y-4 animate-pop"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-sm font-bold text-ink">
          <Sparkles className="w-4 h-4 text-brand" />
          <span>{t.todaySessionTitle || "Today's Session"}</span>
          {plan.semesterWeek && (
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-axiom/12 text-axiom border border-axiom/30">
              W{plan.semesterWeek}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {onRefreshPlan && (
            <button
              type="button"
              data-testid="today-session-refresh-btn"
              onClick={() => {
                onRefreshPlan();
                setLocalCompleted([]);
                setIdx(0);
                setShowComplete(false);
              }}
              aria-label={t.todaySessionRefreshBtn || 'Refresh Plan'}
              title={t.todaySessionRefreshBtn || 'Refresh Plan'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-ink-muted hover:text-ink hover:bg-elevated transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.todaySessionRefreshBtn || 'Refresh Plan'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close || 'Close'}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Step progress bar (clickable segments to review/switch items) */}
      <div className="flex gap-1">
        {plan.items.map((it, i) => (
          <button
            key={it.id}
            type="button"
            onClick={() => {
              setIdx(i);
              setShowComplete(false);
            }}
            aria-label={`${i + 1} / ${plan.items.length}`}
            className={`h-2 flex-1 rounded-full transition-colors ${
              completed.includes(it.id)
                ? 'bg-success'
                : !showingDone && i === safeIdx
                ? 'bg-brand'
                : 'bg-line-subtle hover:bg-line'
            }`}
          />
        ))}
      </div>

      {showingDone ? (
        <div className="rounded-xl bg-success/10 border border-success/35 p-5 text-center space-y-3">
          <Trophy className="w-8 h-8 text-success mx-auto" />
          <div className="text-base font-bold text-ink">
            {t.todaySessionDoneTitle || 'Daily Session Complete!'}
          </div>
          <p className="text-xs text-ink-secondary">
            {t.todaySessionDoneDesc ||
              'Great work mixing spaced recall, prerequisite checks, and proof practice.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onRefreshPlan && (
              <button
                type="button"
                data-testid="today-session-done-refresh-btn"
                onClick={() => {
                  onRefreshPlan();
                  setLocalCompleted([]);
                  setIdx(0);
                  setShowComplete(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-xs font-medium text-ink-secondary hover:text-ink transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.todaySessionRefreshBtn || 'Refresh Plan'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition"
            >
              {t.close || 'Done'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-xs font-mono text-ink-muted">
            {safeIdx + 1} / {plan.items.length} · ~{plan.estimatedMinutes} min
          </div>

          {item.kind === 'flashcard' && (() => {
            const card = cardMap[item.cardId];
            return (
              <div className="rounded-xl bg-subtle/70 border border-line-subtle p-4 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-axiom">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{t.sessionStepFlashcard || 'Smart Sprint Recall'}</span>
                </div>
                <div className="text-sm font-semibold text-ink">
                  {card ? <MathText content={getCardText(card, locale).title} /> : item.cardId}
                </div>
              </div>
            );
          })()}

          {item.kind === 'prereq_card' && (() => {
            const card = cardMap[item.cardId];
            return (
              <div className="rounded-xl bg-subtle/70 border border-amber-500/35 p-4 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  <Compass className="w-3.5 h-3.5" />
                  <span>
                    {t.sessionStepPrereq || 'Prerequisite Repair'} (
                    {item.status === 'locked'
                      ? t.prereqStatusLocked || 'locked'
                      : t.prereqStatusWeak || 'weak'}
                    )
                  </span>
                </div>
                <div className="text-sm font-semibold text-ink">
                  {card ? <MathText content={getCardText(card, locale).title} /> : item.cardId}
                </div>
              </div>
            );
          })()}

          {item.kind === 'counterexample' && (() => {
            const drill = (course.counterexampleDrills || []).find((d) => d.id === item.drillId);
            return (
              <div className="rounded-xl bg-subtle/70 border border-danger/35 p-4 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-danger">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>
                    {t.sessionStepMisconception || 'Misconception Check'}:{' '}
                    {getMisconceptionLabel(item.misconceptionTag, t)}
                  </span>
                </div>
                <div className="text-sm font-semibold text-ink">
                  {drill ? (
                    <MathText content={getLocalizedText(drill.theoremTitle, locale)} />
                  ) : (
                    item.drillId
                  )}
                </div>
              </div>
            );
          })()}

          {item.kind === 'exercise' && (() => {
            const ex = course.exercises.find((e) => e.id === item.exerciseId);
            return (
              <div className="rounded-xl bg-subtle/70 border border-success/35 p-4 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-success">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {item.reason === 'due_review'
                      ? t.sessionStepReview || 'Due Proof Review'
                      : item.reason === 'misconception_check'
                      ? t.sessionStepMisconception || 'Misconception Check'
                      : t.sessionStepProof || 'Proof Practice'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-ink">
                  {ex ? <MathText content={getLocalizedText(ex.title, locale)} /> : item.exerciseId}
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              data-testid="today-session-open-item"
              onClick={() => handleLaunchItem(item)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition"
            >
              <span>{t.todaySessionOpenItemBtn || 'Open & Practice'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="today-session-mark-next"
              onClick={markAndNext}
              className="px-3 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-xs font-medium text-ink-secondary hover:text-ink transition"
            >
              {t.todaySessionNextBtn || 'Mark Done & Next'}
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
