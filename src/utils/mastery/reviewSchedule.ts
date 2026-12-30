import type {
  CardRecallRecord,
  CourseData,
  CourseProgressState,
  ExerciseMasteryRecord,
  PracticeExercise,
  SelfCheckConfidence
} from '../../types';
import { getUnlockedStageIds, isCardRecallDue, isExerciseDue } from '../../data/progressionRules';

export { getUnlockedStageIds, isCardRecallDue, isExerciseDue };

export const DAY_MS = 24 * 60 * 60 * 1000;

const SM2_DEFAULT_EASE = 2.5;
const SM2_MIN_EASE = 1.3;
const SM2_MAX_EASE = 3.0;
const SM2_MAX_INTERVAL_DAYS = 90;

export function updateSm2Ease(prevEase: number | undefined, quality: 2 | 4 | 5): number {
  const ef =
    typeof prevEase === 'number' && Number.isFinite(prevEase)
      ? Math.min(SM2_MAX_EASE, Math.max(SM2_MIN_EASE, prevEase))
      : SM2_DEFAULT_EASE;
  const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  return Math.round(Math.min(SM2_MAX_EASE, Math.max(SM2_MIN_EASE, ef + delta)) * 100) / 100;
}

export function computeNextSm2Days(
  prevIntervalDays: number,
  nextStreak: number,
  easeFactor: number,
  rating: SelfCheckConfidence
): number {
  if (rating === 'again') return 0;
  let days: number;
  if (nextStreak <= 1) {
    days = rating === 'easy' ? 3 : 1;
  } else if (nextStreak === 2) {
    days = rating === 'easy' ? 8 : 6;
  } else {
    const base = Math.max(prevIntervalDays, 6);
    days = Math.round(base * easeFactor * (rating === 'easy' ? 1.3 : 1));
  }
  if (prevIntervalDays > 0 && days < prevIntervalDays) {
    days = prevIntervalDays;
  }
  return Math.min(SM2_MAX_INTERVAL_DAYS, Math.max(1, days));
}

export function getTodayKey(now: number = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDueExercises(
  course: CourseData,
  unlockedStageIds: Set<string>,
  masteryMap: Record<string, ExerciseMasteryRecord>,
  now: number = Date.now()
): PracticeExercise[] {
  return course.exercises
    .filter((ex) => unlockedStageIds.has(ex.stageId) && isExerciseDue(masteryMap[ex.id], now))
    .sort((a, b) => {
      const ra = masteryMap[a.id];
      const rb = masteryMap[b.id];
      if (ra?.level === 'attempted' && rb?.level !== 'attempted') return -1;
      if (rb?.level === 'attempted' && ra?.level !== 'attempted') return 1;
      return (ra?.nextReviewAt ?? 0) - (rb?.nextReviewAt ?? 0);
    });
}

/** Schedules spaced repetition for Grimoire definition/theorem flashcards using SM-2. */
export function evaluateCardRecall(
  prev: CardRecallRecord | undefined,
  rating: SelfCheckConfidence,
  now: number = Date.now()
): { nextRecord: CardRecallRecord; xpEarned: number } {
  if (rating === 'again') {
    return {
      nextRecord: {
        streak: 0,
        intervalDays: 0,
        lastReviewedAt: now,
        nextReviewAt: now,
        easeFactor: updateSm2Ease(prev?.easeFactor, 2),
        lastRating: 'again'
      },
      xpEarned: 0
    };
  }
  const wasDue = isCardRecallDue(prev, now);
  const scheduledMs =
    prev && prev.nextReviewAt > prev.lastReviewedAt ? prev.nextReviewAt - prev.lastReviewedAt : 0;
  const elapsedMs = prev ? Math.max(0, now - prev.lastReviewedAt) : scheduledMs;
  const earlyReview = Boolean(prev && !wasDue && scheduledMs > 0 && elapsedMs < scheduledMs * 0.5);

  if (earlyReview && prev) {
    // Early practice (<50% of scheduled interval elapsed): preserve lastReviewedAt & nextReviewAt
    // so the scheduled SM-2 interval never shrinks on repeated early practice
    return {
      nextRecord: {
        ...prev,
        lastRating: rating
      },
      xpEarned: 0
    };
  }

  const nextStreak = (prev?.streak ?? 0) + 1;
  const nextEase = updateSm2Ease(prev?.easeFactor, rating === 'easy' ? 5 : 4);
  const rawDays = computeNextSm2Days(prev?.intervalDays ?? 0, nextStreak, nextEase, rating);
  const intervalDays =
    prev && !wasDue && scheduledMs > 0
      ? Math.max(
          prev.intervalDays,
          Math.round(prev.intervalDays + (rawDays - prev.intervalDays) * Math.min(1, elapsedMs / scheduledMs))
        )
      : rawDays;
  return {
    nextRecord: {
      streak: nextStreak,
      intervalDays,
      lastReviewedAt: now,
      nextReviewAt: now + intervalDays * DAY_MS,
      easeFactor: nextEase,
      lastRating: rating
    },
    xpEarned: wasDue ? (rating === 'easy' ? 15 : 10) : 0
  };
}

/**
 * Identifies exercises that belong in the Mistake Notebook.
 * Clears automatically once the student recovers to `mastered` or builds a 2+ correct streak.
 */
export function isExerciseMistake(record: ExerciseMasteryRecord | undefined): boolean {
  if (!record || record.attempts === 0) return false;
  if (record.level === 'attempted' || record.confidence === 'again') return true;
  if (record.level === 'mastered' || record.streak >= 2) return false;
  return record.attempts > record.correctCount;
}

export interface ReviewForecastDay {
  dayOffset: number;
  dateKey: string;
  label: string;
  exercisesDue: number;
  flashcardsDue: number;
  totalDue: number;
}

/**
 * Computes a multi-day spaced-repetition forecast (Day 0 = overdue + due today,
 * Day 1..N-1 = upcoming days) across unlocked exercises and scheduled flashcards.
 */
export function computeReviewForecast(
  course: CourseData,
  progress: CourseProgressState,
  days: number = 7,
  now: number = Date.now()
): ReviewForecastDay[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const baseYear = startOfToday.getFullYear();
  const baseMonth = startOfToday.getMonth();
  const baseDate = startOfToday.getDate();

  const dayStarts: number[] = [];
  const buckets: ReviewForecastDay[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(baseYear, baseMonth, baseDate + i);
    const dayTs = d.getTime();
    dayStarts.push(dayTs);
    buckets.push({
      dayOffset: i,
      dateKey: getTodayKey(dayTs),
      label: `${d.getDate()}.${d.getMonth() + 1}`,
      exercisesDue: 0,
      flashcardsDue: 0,
      totalDue: 0
    });
  }
  const endBoundMs = new Date(baseYear, baseMonth, baseDate + days).getTime();

  const unlockedSet = new Set(progress.unlockedIds);
  const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);

  const bucketIndexFor = (ts: number): number => {
    if (days <= 0) return -1;
    if (ts >= endBoundMs) return days;
    for (let i = days - 1; i >= 1; i--) {
      if (ts >= dayStarts[i]) return i;
    }
    return 0;
  };

  for (const ex of course.exercises) {
    if (!unlockedStageIds.has(ex.stageId)) continue;
    const rec = progress.exerciseMastery[ex.id];
    if (!rec || rec.level === 'not_started') continue;
    const idx = rec.level === 'attempted' ? 0 : bucketIndexFor(rec.nextReviewAt);
    if (idx >= 0 && idx < days) {
      buckets[idx].exercisesDue += 1;
      buckets[idx].totalDue += 1;
    }
  }

  const cardRecall = progress.cardRecall || {};
  for (const card of course.cards) {
    if (card.category === 'auxiliary' || card.category === 'catalyst' || !unlockedSet.has(card.id))
      continue;
    const rec = cardRecall[card.id];
    if (!rec) continue;
    const idx = bucketIndexFor(rec.nextReviewAt);
    if (idx >= 0 && idx < days) {
      buckets[idx].flashcardsDue += 1;
      buckets[idx].totalDue += 1;
    }
  }

  return buckets;
}

/**
 * Collects all scheduled spaced-repetition review timestamps across all courses
 * so the Service Worker can compute live due counts from IndexedDB offline.
 */
export function collectUpcomingReviewTimestamps(
  courses: CourseData[],
  progressByCourse: Record<string, CourseProgressState>,
  now: number = Date.now()
): { dueNow: number; upcomingTimestamps: number[] } {
  const upcomingTimestamps: number[] = [];

  for (const course of courses) {
    const progress = progressByCourse[course.courseId];
    if (!progress) continue;
    const unlockedSet = new Set(progress.unlockedIds);
    const unlockedStageIds = getUnlockedStageIds(course, unlockedSet, progress.sandboxMode);

    for (const ex of course.exercises) {
      if (!unlockedStageIds.has(ex.stageId)) continue;
      const rec = progress.exerciseMastery[ex.id];
      if (!rec || rec.level === 'not_started') continue;
      upcomingTimestamps.push(rec.level === 'attempted' ? now : rec.nextReviewAt);
    }

    const cardRecall = progress.cardRecall || {};
    for (const card of course.cards) {
      if (
        card.category === 'auxiliary' ||
        card.category === 'catalyst' ||
        !unlockedSet.has(card.id)
      ) {
        continue;
      }
      const rec = cardRecall[card.id];
      if (!rec) continue;
      upcomingTimestamps.push(rec.nextReviewAt);
    }
  }

  const dueNow = upcomingTimestamps.filter((ts) => ts <= now).length;
  return { dueNow, upcomingTimestamps };
}
