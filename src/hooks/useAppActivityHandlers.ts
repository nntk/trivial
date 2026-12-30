import { useCallback } from 'react';
import type {
  CourseData,
  CourseProgressState,
  Locale,
  MisconceptionTag,
  PracticeExercise,
  SelfCheckConfidence
} from '../types';
import type { AttemptOutcome } from '../utils/mastery';
import { getTodayKey } from '../utils/mastery';
import {
  exportAllProgressJson,
  parseImportedProgressJson,
  type UnknownCoursesMap
} from '../utils/progress';
import { shareOrDownloadJson } from '../utils/pwa';
import { playDiscovery, playExerciseResult } from '../utils/sfx';
import { burstMasteryUp } from '../utils/celebrate';
import type { ExerciseAttemptPayload } from '../components/ExerciseLab';
import type { PendingImportState } from '../components/shared/AppOverlayHost';
import type { UiTextMap } from '../i18n';

export function useAppActivityHandlers(options: {
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  locale: Locale;
  localeUpdatedAt?: number;
  t: UiTextMap;
  recordBossVictory: (bossId: string) => boolean;
  recordExerciseAttempt: (payload: ExerciseAttemptPayload) => {
    outcome: AttemptOutcome;
    isEffectivelyCorrect: boolean;
  };
  recordMisconception: (tag: MisconceptionTag, sourceId: string) => void;
  completeVisualChallenge: (challengeKey: string, xpReward?: number) => boolean;
  recordExamBatch: (
    attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
    mode: 'mock' | 'mastery',
    preRecordedXp?: number
  ) => { totalXp: number; promotions: number };
  recordCardRecall: (cardId: string, rating: SelfCheckConfidence) => { xpEarned: number };
  recordCounterexampleSolved: (key: string, xp: number) => boolean;
  pushXpToast: (text: string, sub?: string) => void;
  setShowSettingsMenu: (val: boolean) => void;
  setPendingImport: (val: PendingImportState | null) => void;
}) {
  const {
    courses,
    progressByCourse,
    unknownCourses,
    locale,
    localeUpdatedAt,
    t,
    recordBossVictory,
    recordExerciseAttempt,
    recordMisconception,
    completeVisualChallenge,
    recordExamBatch,
    recordCardRecall,
    recordCounterexampleSolved,
    pushXpToast,
    setShowSettingsMenu,
    setPendingImport
  } = options;

  const handleBossVictory = useCallback(
    (bossId: string) => {
      if (recordBossVictory(bossId)) pushXpToast('+150 XP', t.bossVictoryTitle);
    },
    [recordBossVictory, pushXpToast, t.bossVictoryTitle]
  );

  const handleRecordExerciseAttempt = useCallback(
    (payload: ExerciseAttemptPayload) => {
      if (payload.misconceptionTags?.length) {
        for (const tag of payload.misconceptionTags) {
          recordMisconception(tag, payload.exercise.id);
        }
      }
      const { outcome, isEffectivelyCorrect } = recordExerciseAttempt(payload);
      const hitMastered = outcome.promoted && outcome.nextLevel === 'mastered';
      playExerciseResult(isEffectivelyCorrect, outcome.nextCombo);
      if (hitMastered) burstMasteryUp();
      if (outcome.xpEarned > 0) {
        const sub =
          outcome.nextLevel === 'mastered'
            ? `👑 ${t.masteryMastered}!`
            : outcome.promoted
            ? `★ ${outcome.nextLevel === 'proficient' ? t.masteryProficient : t.masteryFamiliar}!`
            : outcome.multiplier > 1
            ? `🔥 ${outcome.multiplier}× Combo`
            : undefined;
        pushXpToast(`+${outcome.xpEarned} XP`, sub);
      }
      return outcome.xpEarned;
    },
    [
      recordExerciseAttempt,
      recordMisconception,
      pushXpToast,
      t.masteryFamiliar,
      t.masteryMastered,
      t.masteryProficient
    ]
  );

  const handleCompleteVisualChallenge = useCallback(
    (challengeKey: string, xpReward: number = 20) => {
      if (completeVisualChallenge(challengeKey, xpReward)) {
        pushXpToast(`+${xpReward} XP`, t.visualChallengeSolvedToast || 'Visual Challenge Verified!');
      }
    },
    [completeVisualChallenge, pushXpToast, t.visualChallengeSolvedToast]
  );

  const handleRecordExamBatch = useCallback(
    (
      attempts: Array<{ exercise: PracticeExercise; correct: boolean; alreadyRecorded?: boolean }>,
      mode: 'mock' | 'mastery',
      preRecordedXp?: number
    ) => {
      const { totalXp, promotions } = recordExamBatch(attempts, mode, preRecordedXp);
      if (totalXp > 0) {
        if (promotions > 0) {
          playDiscovery();
          burstMasteryUp();
        } else {
          playExerciseResult(true, 2);
        }
        pushXpToast(
          `+${totalXp} XP`,
          promotions > 0 ? `👑 ${promotions}× ${t.masteryUpToast}` : undefined
        );
      }
    },
    [recordExamBatch, pushXpToast, t.masteryUpToast]
  );

  const handleRecordCardRecall = useCallback(
    (cardId: string, rating: SelfCheckConfidence) => {
      const { xpEarned } = recordCardRecall(cardId, rating);
      playExerciseResult(rating !== 'again', rating === 'easy' ? 3 : 1);
      if (xpEarned > 0) pushXpToast(`+${xpEarned} XP`, t.flashcardsTab);
    },
    [recordCardRecall, pushXpToast, t.flashcardsTab]
  );

  const handleSolveCounterexample = useCallback(
    (key: string, xp: number, label: string) => {
      if (recordCounterexampleSolved(key, xp) && xp > 0) {
        playExerciseResult(true, 2);
        pushXpToast(`+${xp} XP`, label);
      }
    },
    [recordCounterexampleSolved, pushXpToast]
  );

  const handleExportProgress = async () => {
    const json = exportAllProgressJson(
      courses,
      progressByCourse,
      locale,
      localeUpdatedAt,
      unknownCourses
    );
    const outcome = await shareOrDownloadJson(
      `trivial-progress-${getTodayKey()}.json`,
      json,
      t.backupSectionTitle
    );
    setShowSettingsMenu(false);
    if (outcome !== 'cancelled') pushXpToast(t.exportDoneToast);
  };

  const handleImportProgressFile = (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      pushXpToast(t.importErrorToast);
      setShowSettingsMenu(false);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      pushXpToast(t.importErrorToast);
      setShowSettingsMenu(false);
    };
    reader.onload = () => {
      const parsed = parseImportedProgressJson(String(reader.result || ''), courses);
      if (parsed) setPendingImport(parsed);
      else pushXpToast(t.importErrorToast);
      setShowSettingsMenu(false);
    };
    reader.readAsText(file);
  };

  return {
    handleBossVictory,
    handleRecordExerciseAttempt,
    handleCompleteVisualChallenge,
    handleRecordExamBatch,
    handleRecordCardRecall,
    handleSolveCounterexample,
    handleExportProgress,
    handleImportProgressFile
  };
}
