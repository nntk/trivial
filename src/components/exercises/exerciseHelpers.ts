import type {
  ExerciseDifficulty,
  ExerciseKind,
  GuidedProofTier,
  MasteryLevel,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../../types';
import type { UiTextMap } from '../../i18n';

export interface ExerciseAttemptPayload {
  exercise: PracticeExercise;
  correct: boolean;
  hintsUsed: number;
  mode: 'practice' | 'exam' | 'mastery';
  confidence?: SelfCheckConfidence;
  guidedTier?: GuidedProofTier;
  effortBypassed?: boolean;
  misconceptionTags?: MisconceptionTag[];
}

export function getDifficultyDot(diff: ExerciseDifficulty) {
  switch (diff) {
    case 'warmup':
      return 'bg-emerald-400';
    case 'standard':
      return 'bg-amber-400';
    case 'exam':
      return 'bg-rose-400';
  }
}

export function getDifficultyLabel(diff: ExerciseDifficulty, t: UiTextMap) {
  if (diff === 'warmup') return t.diffWarmup;
  if (diff === 'standard') return t.diffStandard;
  return t.diffExam;
}

export function getKindLabel(kind: ExerciseKind, t: UiTextMap) {
  if (kind === 'true_false') return t.kindTrueFalse;
  if (kind === 'multiple_choice') return t.kindMultipleChoice;
  if (kind === 'guided_proof') return t.kindGuidedProof;
  return t.kindSelfCheck;
}

export function getMasteryBadgeMeta(level: MasteryLevel, t: UiTextMap) {
  switch (level) {
    case 'mastered':
      return {
        label: t.masteryMastered,
        dot: 'bg-amber-400',
        cls: 'bg-brand/10 text-brand-text border-brand/30'
      };
    case 'proficient':
      return {
        label: t.masteryProficient,
        dot: 'bg-emerald-400',
        cls: 'bg-success/10 text-success border-success/30'
      };
    case 'familiar':
      return {
        label: t.masteryFamiliar,
        dot: 'bg-sky-400',
        cls: 'bg-axiom/10 text-axiom border-axiom/30'
      };
    case 'attempted':
      return {
        label: t.masteryAttempted,
        dot: 'bg-rose-400',
        cls: 'bg-danger/10 text-danger border-danger/30'
      };
    default:
      return {
        label: t.masteryNotStarted,
        dot: 'bg-line-strong',
        cls: 'bg-subtle text-ink-muted border-line-subtle'
      };
  }
}

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
