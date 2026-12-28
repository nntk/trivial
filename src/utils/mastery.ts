export {
  getTodayKey,
  getUnlockedStageIds,
  isExerciseDue,
  getDueExercises,
  isCardRecallDue,
  evaluateCardRecall,
  isExerciseMistake,
  computeReviewForecast,
  collectUpcomingReviewTimestamps,
  type ReviewForecastDay
} from './mastery/reviewSchedule';

export {
  MASTERY_POINTS,
  MASTERY_ORDER,
  getComboMultiplier,
  getBaseExerciseXp,
  getMasteryLevel,
  evaluateExerciseAttempt,
  getExerciseExamPoints,
  computeWeightedExamScore,
  type AttemptOutcome,
  type WeightedExamBreakdown
} from './mastery/examScoring';

export {
  computeCourseMasterySummary,
  getTheoremNodeStatus,
  type ChapterMasteryStat,
  type CourseMasterySummary,
  type TheoremNodeStatus
} from './mastery/courseSummary';
