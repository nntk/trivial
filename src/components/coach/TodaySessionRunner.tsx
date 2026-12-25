import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Layers,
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

export interface TodaySessionRunnerProps {
  plan: TodaySessionPlan;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  locale: Locale;
  t: Record<string, string>;
  onOpenFlashcards: () => void;
  onOpenCounterexamples: () => void;
  onOpenExercise: (stageId: string) => void;
  onInspectCard: (cardId: string) => void;
  onClose: () => void;
}

export function TodaySessionRunner({
  plan,
  course,
  cardMap,
  locale,
  t,
  onOpenFlashcards,
  onOpenCounterexamples,
  onOpenExercise,
  onInspectCard,
  onClose
}: TodaySessionRunnerProps) {
  const [idx, setIdx] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);

  const item: SessionQueueItem | undefined = plan.items[idx];
  const allDone = completed.length >= plan.items.length || !item;

  const markAndNext = () => {
    if (!item) return;
    if (!completed.includes(item.id)) {
      setCompleted((prev) => [...prev, item.id]);
    }
    if (idx + 1 < plan.items.length) {
      setIdx((i) => i + 1);
    } else {
      setIdx(plan.items.length);
    }
  };

  const handleLaunchItem = (cur: SessionQueueItem) => {
    if (cur.kind === 'flashcard') {
      onOpenFlashcards();
      onClose();
    } else if (cur.kind === 'prereq_card') {
      onInspectCard(cur.cardId);
    } else if (cur.kind === 'counterexample') {
      onOpenCounterexamples();
      onClose();
    } else {
      const ex = course.exercises.find((e) => e.id === cur.exerciseId);
      if (ex) {
        onOpenExercise(ex.stageId);
        onClose();
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.todaySessionTitle || "Today's Session"}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-surface border border-brand/40 shadow-2xl p-5 space-y-4 animate-pop"
        onClick={(e) => e.stopPropagation()}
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
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close || 'Close'}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step progress bar */}
        <div className="flex gap-1">
          {plan.items.map((it, i) => (
            <div
              key={it.id}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                completed.includes(it.id)
                  ? 'bg-success'
                  : i === idx
                  ? 'bg-brand'
                  : 'bg-line-subtle'
              }`}
            />
          ))}
        </div>

        {allDone ? (
          <div className="rounded-xl bg-success/10 border border-success/35 p-5 text-center space-y-3">
            <Trophy className="w-8 h-8 text-success mx-auto" />
            <div className="text-base font-bold text-ink">
              {t.todaySessionDoneTitle || 'Daily Session Complete!'}
            </div>
            <p className="text-xs text-ink-secondary">
              {t.todaySessionDoneDesc ||
                'Great work mixing spaced recall, prerequisite checks, and proof practice.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition"
            >
              {t.close || 'Done'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-xs font-mono text-ink-muted">
              {idx + 1} / {plan.items.length} · ~{plan.estimatedMinutes} min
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
                      {t.sessionStepPrereq || 'Prerequisite Repair'} ({item.status})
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
                onClick={() => handleLaunchItem(item)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition"
              >
                <span>{t.todaySessionOpenItemBtn || 'Open & Practice'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={markAndNext}
                className="px-3 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-xs font-medium text-ink-secondary hover:text-ink transition"
              >
                {t.todaySessionNextBtn || 'Mark Done & Next'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
