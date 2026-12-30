import { Award, BookOpen, Play, RotateCcw, Timer } from 'lucide-react';
import type { UiTextMap } from '../../i18n';

export function MasteryChallengeSetupCard({
  dueCount,
  unlockedCount,
  t,
  onStart
}: {
  dueCount: number;
  unlockedCount: number;
  t: UiTextMap;
  onStart: () => void;
}) {
  return (
    <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6 space-y-4">
      <div className="space-y-1">
        <h3 className="text-base sm:text-lg font-semibold text-ink inline-flex items-center gap-2">
          <Award className="w-5 h-5 text-brand" />
          <span>{t.masteryChallengeTitle}</span>
        </h3>
        <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
          {t.masteryChallengeDesc}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-ink-secondary">
        <span className="px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle inline-flex items-center gap-1.5">
          <RotateCcw className="w-3 h-3 text-danger" />
          <span>{t.onlyDueFilter}:</span>
          <b className="font-mono text-ink">{dueCount}</b>
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle inline-flex items-center gap-1.5">
          <BookOpen className="w-3 h-3 text-success" />
          <span>{t.examUnlockedOnly}:</span>
          <b className="font-mono text-ink">{unlockedCount}</b>
        </span>
      </div>
      {unlockedCount === 0 ? (
        <div className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-xs sm:text-sm text-brand-text">
          {t.examNotEnough}
        </div>
      ) : (
        <button
          type="button"
          onClick={onStart}
          className="px-5 py-2.5 rounded-xl bg-brand text-ink-inverse font-semibold text-sm hover:opacity-95 transition inline-flex items-center gap-2"
        >
          <Award className="w-4 h-4" />
          <span>{t.startMasteryChallengeBtn}</span>
        </button>
      )}
    </div>
  );
}

export function MockExamSetupCard({
  unlockedCount,
  examLength,
  examMix,
  examTimerMin,
  t,
  onSetLength,
  onSetMix,
  onSetTimer,
  onStart
}: {
  unlockedCount: number;
  examLength: number;
  examMix: 'balanced' | 'exam_only';
  examTimerMin: number;
  t: UiTextMap;
  onSetLength: (n: number) => void;
  onSetMix: (mix: 'balanced' | 'exam_only') => void;
  onSetTimer: (mins: number) => void;
  onStart: () => void;
}) {
  return (
    <div className="rounded-2xl border border-line-subtle bg-surface p-5 sm:p-6 space-y-5">
      <div>
        <h3 className="text-base sm:text-lg font-semibold text-ink inline-flex items-center gap-2">
          <Timer className="w-5 h-5 text-axiom" />
          <span>{t.examSetupTitle}</span>
        </h3>
        <p className="text-xs text-ink-muted mt-1">
          {t.examUnlockedOnly}: {unlockedCount} {t.exercisesTab}
        </p>
      </div>

      {unlockedCount === 0 ? (
        <div className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-xs sm:text-sm text-brand-text">
          {t.examNotEnough}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-ink-secondary">{t.examLengthLabel}</div>
              <div className="flex gap-1.5">
                {[4, 6, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onSetLength(n)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition ${
                      examLength === n
                        ? 'bg-elevated text-ink border-line shadow-sm'
                        : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-ink-secondary">{t.examMixLabel}</div>
              <div className="flex flex-col gap-1.5">
                {(
                  [
                    ['balanced', t.examMixBalanced],
                    ['exam_only', t.examMixExamOnly]
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onSetMix(val)}
                    className={`py-1.5 px-3 rounded-lg text-xs font-medium border text-left transition ${
                      examMix === val
                        ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                        : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-ink-secondary">{t.examTimerLabel}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[0, 15, 30, 45].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onSetTimer(mins)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition ${
                      examTimerMin === mins
                        ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                        : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
                    }`}
                  >
                    {mins === 0 ? t.examTimerOff : `${mins} min`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStart}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand text-ink-inverse font-semibold text-sm hover:opacity-95 transition inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4" />
            <span>{t.startExam}</span>
          </button>
        </>
      )}
    </div>
  );
}
