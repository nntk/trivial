import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { Award, BarChart3, Check, CheckCircle2, RotateCcw, Timer } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  ChapterStage,
  ExerciseMasteryRecord,
  LeanVerification,
  Locale,
  MathCard,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../../types';
import { ProofRubricPanel } from './ProofRubricPanel';
import { MathText } from '../../utils/math';
import { getLocalizedText } from '../../utils/helpers';
import { deterministicShuffle } from '../../utils/shuffle';
import {
  computeWeightedExamScore,
  getExerciseExamPoints,
  getMasteryLevel
} from '../../utils/mastery';
import { ExerciseSubFallback } from './ExerciseSubFallback';
import {
  type ExerciseAttemptPayload,
  formatTimer,
  getDifficultyDot,
  getDifficultyLabel,
  getMasteryBadgeMeta
} from './exerciseHelpers';
import type { UiTextMap } from '../../i18n';

const ProofWorkspace = lazy(() =>
  import('./ProofWorkspace').then((m) => ({ default: m.ProofWorkspace }))
);
const GuidedProofBuilder = lazy(() =>
  import('./GuidedProofBuilder').then((m) => ({ default: m.GuidedProofBuilder }))
);

export interface ExamChallengeRunnerProps {
  examModeKind: 'mock' | 'mastery';
  examQuestions: PracticeExercise[];
  examAnswers: Record<string, boolean | string>;
  examSelfGrades: Record<string, SelfCheckConfidence>;
  examSubmitted: boolean;
  examTimerMin: number;
  secondsLeft: number;
  examSessionNonce: number;
  stageById: Record<string, ChapterStage>;
  cardMap: Record<string, MathCard>;
  solvedExerciseIds: Set<string>;
  masteryMap: Record<string, ExerciseMasteryRecord>;
  locale: Locale;
  t: UiTextMap;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  onSubmit: () => void;
  onExit: () => void;
  onSelectAnswer: (exerciseId: string, answer: boolean | string) => void;
  onSetSelfGrade: (exerciseId: string, confidence: SelfCheckConfidence) => void;
  onRecordGuidedProofAttempt: (
    exercise: PracticeExercise,
    correct: boolean,
    effectiveHintsUsed: number,
    meta?: {
      effortBypassed?: boolean;
      confidence?: SelfCheckConfidence;
      misconceptionTags?: MisconceptionTag[];
    }
  ) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number | void;
  onUpdateLatestExamHistory: (
    questions: PracticeExercise[],
    correctById: Record<string, boolean>,
    extraXp?: number
  ) => void;
  onInspectLean: (receipt: LeanVerification) => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
}

export function ExamChallengeRunner({
  examModeKind,
  examQuestions,
  examAnswers,
  examSelfGrades,
  examSubmitted,
  examTimerMin,
  secondsLeft,
  examSessionNonce,
  stageById,
  cardMap,
  solvedExerciseIds,
  masteryMap,
  locale,
  t,
  aiConfig,
  aiContext,
  onSubmit,
  onExit,
  onSelectAnswer,
  onSetSelfGrade,
  onRecordGuidedProofAttempt,
  onRecordMisconception,
  onRecordAttempt,
  onUpdateLatestExamHistory,
  onInspectLean,
  onAskAiExercise
}: ExamChallengeRunnerProps) {
  const isPassingGrade = (g: SelfCheckConfidence | undefined): boolean =>
    g === 'easy' || g === 'good';

  const buildExamCorrectById = (
    grades: Record<string, SelfCheckConfidence>
  ): Record<string, boolean> => {
    const correctById: Record<string, boolean> = {};
    examQuestions.forEach((eq) => {
      const ea = examAnswers[eq.id];
      correctById[eq.id] =
        (eq.kind === 'true_false' && ea === eq.correctBool) ||
        (eq.kind === 'multiple_choice' && ea === eq.correctOptionId) ||
        ((eq.kind === 'self_check' || eq.kind === 'guided_proof') && isPassingGrade(grades[eq.id]));
    });
    return correctById;
  };

  const examScore = useMemo(() => {
    let correct = 0;
    const correctById: Record<string, boolean> = {};
    examQuestions.forEach((q) => {
      const ans = examAnswers[q.id];
      const ok =
        (q.kind === 'true_false' && ans === q.correctBool) ||
        (q.kind === 'multiple_choice' && ans === q.correctOptionId) ||
        ((q.kind === 'self_check' || q.kind === 'guided_proof') &&
          isPassingGrade(examSelfGrades[q.id]));
      correctById[q.id] = ok;
      if (ok) correct += 1;
    });
    const weighted = computeWeightedExamScore(examQuestions, correctById);
    return { correct, total: examQuestions.length, weighted };
  }, [examQuestions, examAnswers, examSelfGrades]);

  const [examWorkByKey, setExamWorkByKey] = useState<Record<string, boolean>>({});
  const handleExamWorkChange = useCallback(
    (exId: string, hasWork: boolean) => {
      if (examSubmitted) return;
      const k = `${examSessionNonce}:${exId}`;
      setExamWorkByKey((prev) => (prev[k] === hasWork ? prev : { ...prev, [k]: hasWork }));
    },
    [examSessionNonce, examSubmitted]
  );

  const handleSelfGrade = (
    q: PracticeExercise,
    correct: boolean,
    hintsUsed: number,
    confidence: SelfCheckConfidence,
    effortBypassed: boolean = false,
    misconceptionTags?: MisconceptionTag[]
  ) => {
    if (examSelfGrades[q.id] !== undefined) return;
    const nextGrades: Record<string, SelfCheckConfidence> = {
      ...examSelfGrades,
      [q.id]: confidence
    };
    onSetSelfGrade(q.id, confidence);
    const xpEarned = onRecordAttempt({
      exercise: q,
      correct,
      hintsUsed,
      mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
      confidence,
      effortBypassed,
      misconceptionTags
    });
    onUpdateLatestExamHistory(
      examQuestions,
      buildExamCorrectById(nextGrades),
      typeof xpEarned === 'number' ? xpEarned : 0
    );
  };

  return (
    <div className="space-y-4">
      <div className="sticky top-[var(--nav-height,56px)] z-20 rounded-xl bg-surface/95 md:backdrop-blur border border-line px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-ink inline-flex items-center gap-1.5">
            {examModeKind === 'mastery' ? (
              <Award className="w-3.5 h-3.5 text-brand" />
            ) : (
              <Timer className="w-3.5 h-3.5 text-axiom" />
            )}
            <span>
              {examModeKind === 'mastery' ? t.masteryChallengeTab : t.examPrepMode}:{' '}
              {examQuestions.length}
            </span>
          </span>
          {examModeKind === 'mock' && examTimerMin > 0 && !examSubmitted && (
            <span
              className={`font-mono font-semibold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                secondsLeft < 120
                  ? 'bg-danger/15 border-danger/45 text-danger'
                  : 'bg-subtle border-line-subtle text-ink'
              }`}
            >
              <Timer className="w-3 h-3" />
              <span>{formatTimer(secondsLeft)}</span>
            </span>
          )}
          {examSubmitted && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="exam-score-summary"
                className="font-semibold px-2.5 py-0.5 rounded-full bg-success/15 border border-success/35 text-success"
              >
                {t.examScoreTitle}: {examScore.correct}/{examScore.total} ·{' '}
                {examScore.weighted.pointsEarned}/{examScore.weighted.pointsMax} {t.examPointsShort}
              </span>
              <span
                data-testid="exam-swiss-grade"
                className="font-mono font-bold px-2.5 py-0.5 rounded-full bg-brand/15 border border-brand/35 text-brand-text"
              >
                {examScore.weighted.swissGrade.toFixed(2)} / 6.00
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!examSubmitted ? (
            <button
              type="button"
              data-testid="exam-submit-btn"
              onClick={onSubmit}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t.submitExam}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line text-ink text-xs font-semibold transition inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.retakeExam}</span>
            </button>
          )}
        </div>
      </div>

      {/* Per-Chapter Weighted Post-Mortem Breakdown */}
      {examSubmitted && examScore.weighted.byStage.length > 0 && (
        <div className="rounded-xl bg-surface border border-line-subtle p-3.5 space-y-2 animate-pop">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-ink-muted inline-flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-brand" />
            <span>{t.examPostMortemTitle}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {examScore.weighted.byStage.map((row) => {
              const st = stageById[row.stageId];
              const pct = row.max > 0 ? Math.round((row.earned / row.max) * 100) : 0;
              return (
                <div
                  key={row.stageId}
                  className="rounded-lg bg-subtle border border-line-subtle px-3 py-2 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink truncate">
                      {st ? getLocalizedText(st.shortTitle, locale) : row.stageId}
                    </span>
                    <span className="font-mono text-brand-text shrink-0">
                      {row.earned}/{row.max} {t.examPointsShort}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
                    <div
                      className={pct >= 70 ? 'h-full bg-emerald-500' : 'h-full bg-rose-500'}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {examQuestions.map((q, idx) => {
        const ans = examAnswers[q.id];
        const st = stageById[q.stageId];
        const stLabel = st ? getLocalizedText(st.shortTitle, locale) : q.stageId;
        const lvl = getMasteryLevel(masteryMap[q.id], solvedExerciseIds.has(q.id));
        const badge = getMasteryBadgeMeta(lvl, t);

        return (
          <div
            key={q.id}
            data-exam-question-id={q.id}
            className="rounded-2xl border border-line-subtle bg-surface p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-ink">
                  #{idx + 1}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                  <span className={`w-1.5 h-1.5 rounded-full ${getDifficultyDot(q.difficulty)}`} />
                  <span>{getDifficultyLabel(q.difficulty, t)}</span>
                </span>
                <span className="text-[11px] font-mono text-ink-muted">
                  · {getExerciseExamPoints(q.difficulty)} {t.examPointsShort} · {stLabel}
                </span>
              </div>
              {lvl !== 'not_started' && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${badge.cls}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                  <span>{badge.label}</span>
                </span>
              )}
            </div>

            <h4 className="text-sm sm:text-base font-bold text-ink">
              <MathText content={getLocalizedText(q.title, locale)} />
            </h4>
            <div className="text-xs sm:text-sm text-ink leading-relaxed bg-subtle border border-line-subtle rounded-xl p-3.5">
              <MathText content={getLocalizedText(q.prompt, locale)} />
            </div>

            {q.kind === 'true_false' && (
              <div className="flex gap-2.5">
                {[true, false].map((val) => {
                  const chosen = ans === val;
                  const correct = q.correctBool === val;
                  let cls = 'flex-1 py-2 px-3 rounded-xl border text-xs font-semibold transition ';
                  if (!examSubmitted) {
                    cls += chosen
                      ? 'bg-axiom/15 border-axiom text-ink'
                      : 'bg-subtle border-line-subtle text-ink-secondary hover:border-line-strong hover:text-ink';
                  } else if (correct) {
                    cls += 'bg-success/15 border-success text-success';
                  } else if (chosen) {
                    cls += 'bg-danger/15 border-danger text-danger';
                  } else {
                    cls += 'bg-subtle/50 border-line-subtle text-ink-muted';
                  }
                  return (
                    <button
                      key={String(val)}
                      disabled={examSubmitted}
                      onClick={() => onSelectAnswer(q.id, val)}
                      className={cls}
                    >
                      {val ? `✓ ${t.trueLabel}` : `✕ ${t.falseLabel}`}
                    </button>
                  );
                })}
              </div>
            )}

            {q.kind === 'multiple_choice' && q.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {deterministicShuffle(q.options, `exam:${examSessionNonce}:${q.id}`).map((opt) => {
                  const chosen = ans === opt.id;
                  const correct = q.correctOptionId === opt.id;
                  let cls = 'text-left p-3 rounded-xl border text-xs sm:text-sm transition ';
                  if (!examSubmitted) {
                    cls += chosen
                      ? 'bg-axiom/15 border-axiom text-ink'
                      : 'bg-subtle border-line-subtle text-ink-secondary hover:border-line-strong hover:text-ink';
                  } else if (correct) {
                    cls += 'bg-success/15 border-success text-ink';
                  } else if (chosen) {
                    cls += 'bg-danger/15 border-danger text-ink';
                  } else {
                    cls += 'bg-subtle/50 border-line-subtle text-ink-muted';
                  }
                  return (
                    <button
                      key={opt.id}
                      disabled={examSubmitted}
                      onClick={() => onSelectAnswer(q.id, opt.id)}
                      className={cls}
                    >
                      <MathText content={getLocalizedText(opt.text, locale)} />
                    </button>
                  );
                })}
              </div>
            )}

            {q.kind === 'guided_proof' && (
              <Suspense fallback={<ExerciseSubFallback />}>
                <GuidedProofBuilder
                  exercise={q}
                  cardMap={cardMap}
                  locale={locale}
                  t={t}
                  aiConfig={aiConfig}
                  aiContext={aiContext}
                  locked={examSubmitted}
                  examMode={!examSubmitted}
                  hideReferenceCopy={!examSubmitted}
                  onBlankWorkChange={(hasWork) => handleExamWorkChange(q.id, hasWork)}
                  onRecordMisconception={onRecordMisconception}
                  onAskAiExercise={onAskAiExercise}
                  onComplete={({
                    correct,
                    effectiveHintsUsed,
                    effortBypassed,
                    confidence,
                    misconceptionTags
                  }) => {
                    if (examSubmitted) return;
                    onRecordGuidedProofAttempt(q, correct, effectiveHintsUsed, {
                      effortBypassed,
                      confidence,
                      misconceptionTags
                    });
                  }}
                />
              </Suspense>
            )}

            {q.kind === 'self_check' && (
              <Suspense fallback={<ExerciseSubFallback />}>
                <ProofWorkspace
                  exercise={q}
                  aiConfig={aiConfig}
                  aiContext={aiContext}
                  t={t}
                  onAskAiExercise={onAskAiExercise}
                  onHasWorkChange={(hasWork) => handleExamWorkChange(q.id, hasWork)}
                  hideReferenceCopy={!examSubmitted}
                  compact
                />
              </Suspense>
            )}

            {examSubmitted && (
              <div className="p-3.5 rounded-xl bg-success/10 border border-success/30 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-success">
                    {t.solutionTitle}
                  </div>
                  {q.verification && (
                    <button
                      type="button"
                      onClick={() => onInspectLean(q.verification!)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/15 hover:bg-success/25 border border-success/35 text-success text-[10px] font-medium transition"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{t.leanVerifiedBadge}</span>
                    </button>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-ink leading-relaxed">
                  <MathText content={getLocalizedText(q.solution, locale)} />
                </div>
                {(q.kind === 'self_check' ||
                  (q.kind === 'guided_proof' && examSelfGrades[q.id] === undefined)) && (
                  q.rubric ? (
                    <div className="pt-2 border-t border-emerald-500/20">
                      <ProofRubricPanel
                        rubric={q.rubric}
                        effortBypassed={!examWorkByKey[`${examSessionNonce}:${q.id}`]}
                        hintsUsed={0}
                        submittedRating={examSelfGrades[q.id] ?? null}
                        locale={locale}
                        t={t}
                        onConfirm={({ confidence, missedTags }) =>
                          handleSelfGrade(
                            q,
                            confidence !== 'again',
                            0,
                            confidence,
                            !examWorkByKey[`${examSessionNonce}:${q.id}`],
                            missedTags
                          )
                        }
                      />
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-emerald-500/20 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-slate-400">{t.examSelfGradePrompt}</span>
                      <button
                        type="button"
                        disabled={
                          examSelfGrades[q.id] !== undefined ||
                          !examWorkByKey[`${examSessionNonce}:${q.id}`]
                        }
                        onClick={() =>
                          handleSelfGrade(
                            q,
                            true,
                            0,
                            'easy',
                            !examWorkByKey[`${examSessionNonce}:${q.id}`]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          examSelfGrades[q.id] === 'easy'
                            ? 'bg-emerald-600 text-white border-emerald-400'
                            : examSelfGrades[q.id] !== undefined ||
                              !examWorkByKey[`${examSessionNonce}:${q.id}`]
                            ? 'bg-subtle text-ink-muted border-line-subtle cursor-not-allowed'
                            : 'bg-elevated text-ink-secondary border-line hover:border-success/60'
                        }`}
                      >
                        ✓ {t.rateEasy}
                      </button>
                      <button
                        type="button"
                        disabled={examSelfGrades[q.id] !== undefined}
                        onClick={() =>
                          handleSelfGrade(
                            q,
                            true,
                            0,
                            'good',
                            !examWorkByKey[`${examSessionNonce}:${q.id}`]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          examSelfGrades[q.id] === 'good'
                            ? 'bg-amber-600 text-white border-amber-400'
                            : examSelfGrades[q.id] !== undefined
                            ? 'bg-subtle text-ink-muted border-line-subtle cursor-not-allowed'
                            : 'bg-elevated text-ink-secondary border-line hover:border-brand/60'
                        }`}
                      >
                        ~ {t.rateGood}
                      </button>
                      <button
                        type="button"
                        disabled={examSelfGrades[q.id] !== undefined}
                        onClick={() =>
                          handleSelfGrade(
                            q,
                            false,
                            0,
                            'again',
                            !examWorkByKey[`${examSessionNonce}:${q.id}`]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          examSelfGrades[q.id] === 'again'
                            ? 'bg-rose-600/80 text-white border-rose-400'
                            : examSelfGrades[q.id] !== undefined
                            ? 'bg-subtle text-ink-muted border-line-subtle cursor-not-allowed'
                            : 'bg-elevated text-ink-secondary border-line hover:border-danger/60'
                        }`}
                      >
                        ✕ {t.rateAgain}
                      </button>
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
