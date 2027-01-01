import { useEffect, useRef, useState } from 'react';
import type {
  CourseData,
  ExerciseDifficulty,
  ExerciseMasteryRecord,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../../types';
import { getMasteryLevel, isExerciseDue } from '../../utils/mastery';
import { useWakeLock } from '../../utils/pwa';
import { type ExerciseAttemptPayload, shuffleArray } from './exerciseHelpers';

interface UseExamChallengeParams {
  courseId: string;
  subMode: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam';
  unlockedExercises: PracticeExercise[];
  dueExercises: PracticeExercise[];
  solvedExerciseIds: Set<string>;
  masteryMap: Record<string, ExerciseMasteryRecord>;
  onRecordAttempt: (payload: ExerciseAttemptPayload) => number | void;
  onRecordExamBatch: (
    attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
    mode: 'mock' | 'mastery',
    preRecordedXp?: number
  ) => void;
}

export function useExamChallenge(params: UseExamChallengeParams) {
  const {
    courseId,
    subMode,
    unlockedExercises,
    dueExercises,
    solvedExerciseIds,
    masteryMap,
    onRecordAttempt,
    onRecordExamBatch
  } = params;

  const [examLength, setExamLength] = useState<number>(4);
  const [examMix, setExamMix] = useState<'balanced' | 'exam_only'>('balanced');
  const [examTimerMin, setExamTimerMin] = useState<number>(15);
  const [examModeKind, setExamModeKind] = useState<'mock' | 'mastery'>('mock');
  const [examQuestions, setExamQuestions] = useState<PracticeExercise[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<string, boolean | string>>({});
  const [examSelfGrades, setExamSelfGrades] = useState<Record<string, SelfCheckConfidence>>({});
  const [examSubmitted, setExamSubmitted] = useState<boolean>(false);
  const [examSessionNonce, setExamSessionNonce] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [examTimerArmed, setExamTimerArmed] = useState<boolean>(false);

  const examPreRecordedXpRef = useRef<number>(0);
  const examRecordedGuidedIdsRef = useRef<Set<string>>(new Set());
  const examEndsAtRef = useRef<number | null>(null);
  const submitExamRef = useRef<() => void>(() => {});

  useWakeLock((subMode === 'exam' || subMode === 'mastery') && examQuestions.length > 0 && !examSubmitted);

  const clearExamSession = () => {
    setExamQuestions([]);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    setExamTimerArmed(false);
    setSecondsLeft(0);
    examEndsAtRef.current = null;
    examPreRecordedXpRef.current = 0;
  };

  useEffect(() => {
    clearExamSession();
  }, [courseId]);

  const examTimerRunning =
    subMode === 'exam' && examQuestions.length > 0 && !examSubmitted && examTimerArmed;
  useEffect(() => {
    if (!examTimerRunning) return;
    const syncRemaining = () => {
      const endsAt = examEndsAtRef.current;
      if (endsAt === null) return;
      setSecondsLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    };
    syncRemaining();
    const id = window.setInterval(syncRemaining, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [examTimerRunning]);

  useEffect(() => {
    if (examTimerRunning && secondsLeft <= 0) {
      submitExamRef.current();
    }
  }, [examTimerRunning, secondsLeft]);

  const startMockExam = () => {
    const pool =
      examMix === 'exam_only'
        ? unlockedExercises.filter((e) => e.difficulty === 'exam')
        : unlockedExercises;
    const source = pool.length > 0 ? pool : unlockedExercises;
    if (source.length === 0) return;

    let picked: PracticeExercise[];
    if (examMix === 'balanced') {
      const pickStratified = (bucket: PracticeExercise[]): PracticeExercise[] => {
        const byStage = new Map<string, PracticeExercise[]>();
        for (const ex of shuffleArray(bucket)) {
          const list = byStage.get(ex.stageId) || [];
          list.push(ex);
          byStage.set(ex.stageId, list);
        }
        const queues = shuffleArray(Array.from(byStage.values())).map((list) =>
          list.sort((a, b) => (isExerciseDue(masteryMap[a.id]) ? 0 : 1) - (isExerciseDue(masteryMap[b.id]) ? 0 : 1))
        );
        const out: PracticeExercise[] = [];
        let cursor = 0;
        while (queues.some((q) => q.length > 0)) {
          const q = queues[cursor % queues.length];
          if (q.length > 0) out.push(q.shift()!);
          cursor += 1;
        }
        return out;
      };
      const byDiff: Record<ExerciseDifficulty, PracticeExercise[]> = {
        warmup: pickStratified(source.filter((e) => e.difficulty === 'warmup')),
        standard: pickStratified(source.filter((e) => e.difficulty === 'standard')),
        exam: pickStratified(source.filter((e) => e.difficulty === 'exam'))
      };
      const targetLen = Math.min(examLength, source.length);
      const order: ExerciseDifficulty[] = ['exam', 'standard', 'warmup'];
      const out: PracticeExercise[] = [];
      let cursor = 0;
      while (out.length < targetLen) {
        const bucket = byDiff[order[cursor % order.length]];
        if (bucket.length > 0) out.push(bucket.shift()!);
        cursor += 1;
        if (cursor > source.length * 4) break;
      }
      picked = out;
    } else {
      picked = shuffleArray(source).slice(0, examLength);
    }

    setExamModeKind('mock');
    setExamSessionNonce((n) => n + 1);
    examPreRecordedXpRef.current = 0;
    examRecordedGuidedIdsRef.current.clear();
    setExamQuestions(picked);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    const durationSec = examTimerMin * 60;
    setSecondsLeft(durationSec);
    examEndsAtRef.current = durationSec > 0 ? Date.now() + durationSec * 1000 : null;
    setExamTimerArmed(examTimerMin > 0);
  };

  const startMasteryChallenge = () => {
    if (unlockedExercises.length === 0) return;
    const dueIds = new Set(dueExercises.map((e) => e.id));
    const bucketDue = shuffleArray(unlockedExercises.filter((e) => dueIds.has(e.id)));
    const bucketProficient = shuffleArray(
      unlockedExercises.filter(
        (e) => !dueIds.has(e.id) && getMasteryLevel(masteryMap[e.id], solvedExerciseIds.has(e.id)) === 'proficient'
      )
    );
    const bucketFamiliar = shuffleArray(
      unlockedExercises.filter(
        (e) => !dueIds.has(e.id) && getMasteryLevel(masteryMap[e.id], solvedExerciseIds.has(e.id)) === 'familiar'
      )
    );
    const bucketOther = shuffleArray(
      unlockedExercises.filter((e) => {
        if (dueIds.has(e.id)) return false;
        const lvl = getMasteryLevel(masteryMap[e.id], solvedExerciseIds.has(e.id));
        return lvl === 'not_started' || lvl === 'mastered';
      })
    );
    const picked = [...bucketDue, ...bucketProficient, ...bucketFamiliar, ...bucketOther].slice(
      0,
      Math.min(6, unlockedExercises.length)
    );
    setExamModeKind('mastery');
    setExamSessionNonce((n) => n + 1);
    examPreRecordedXpRef.current = 0;
    examRecordedGuidedIdsRef.current.clear();
    setExamQuestions(picked);
    setExamAnswers({});
    setExamSelfGrades({});
    setExamSubmitted(false);
    setSecondsLeft(0);
    examEndsAtRef.current = null;
    setExamTimerArmed(false);
  };

  const submitChallengeOrExam = () => {
    if (examSubmitted) return;
    setExamSubmitted(true);
    setExamTimerArmed(false);
    examEndsAtRef.current = null;
    const results: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }> = [];
    examQuestions.forEach((q) => {
      const ans = examAnswers[q.id];
      const sg = examSelfGrades[q.id];
      const passedSelf = sg === 'easy' || sg === 'good';
      if (q.kind === 'true_false') {
        results.push({ exercise: q, correct: ans === q.correctBool });
      } else if (q.kind === 'multiple_choice') {
        results.push({ exercise: q, correct: ans === q.correctOptionId });
      } else if (q.kind === 'guided_proof') {
        const wasCompleted = examRecordedGuidedIdsRef.current.has(q.id);
        results.push({
          exercise: q,
          correct: wasCompleted && passedSelf,
          alreadyRecorded: wasCompleted
        });
      } else {
        results.push({ exercise: q, correct: passedSelf, alreadyRecorded: true });
      }
    });
    if (results.length > 0) {
      onRecordExamBatch(results, examModeKind, examPreRecordedXpRef.current);
    }
  };
  submitExamRef.current = submitChallengeOrExam;

  const handleRecordGuidedProofAttempt = (
    q: PracticeExercise,
    correct: boolean,
    effectiveHintsUsed: number,
    meta?: {
      effortBypassed?: boolean;
      confidence?: SelfCheckConfidence;
      misconceptionTags?: MisconceptionTag[];
    }
  ) => {
    if (examRecordedGuidedIdsRef.current.has(q.id)) return;
    examRecordedGuidedIdsRef.current.add(q.id);
    const effortBypassed = Boolean(meta?.effortBypassed);
    const grade: SelfCheckConfidence = !correct
      ? 'again'
      : meta?.confidence === 'good' || effortBypassed || effectiveHintsUsed > 0
      ? 'good'
      : 'easy';
    setExamSelfGrades((prev) => ({ ...prev, [q.id]: grade }));
    const xp = onRecordAttempt({
      exercise: q,
      correct,
      hintsUsed: effectiveHintsUsed,
      mode: examModeKind === 'mastery' ? 'mastery' : 'exam',
      confidence: grade,
      effortBypassed,
      misconceptionTags: meta?.misconceptionTags
    });
    if (typeof xp === 'number' && xp > 0) {
      examPreRecordedXpRef.current += xp;
    }
  };

  return {
    examLength,
    setExamLength,
    examMix,
    setExamMix,
    examTimerMin,
    setExamTimerMin,
    examModeKind,
    examQuestions,
    examAnswers,
    setExamAnswers,
    examSelfGrades,
    setExamSelfGrades,
    examSubmitted,
    examSessionNonce,
    secondsLeft,
    startMockExam,
    startMasteryChallenge,
    submitChallengeOrExam,
    handleRecordGuidedProofAttempt,
    clearExamSession
  };
}

export type ExerciseLabStageMap = Record<string, CourseData['chapterStages'][number]>;
