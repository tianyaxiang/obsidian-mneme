import { addDays } from './dates';
import type { Mistake, MistakeStatus } from './model';

/** Ebbinghaus-style intervals in days: a mistake answered right after the last one is mastered. */
export const DEFAULT_INTERVALS = [1, 2, 4, 7, 15, 30];

export type ReviewGrade = 'again' | 'hard' | 'good';

export interface ReviewState {
  status: MistakeStatus;
  lastReview: string;
  nextReview: string;
  reviewCount: number;
  streak: number;
}

/** The state after reviewing a mistake on `today`. */
export function review(
  mistake: Pick<Mistake, 'reviewCount' | 'streak'>,
  grade: ReviewGrade,
  today: string,
  intervals = DEFAULT_INTERVALS,
): ReviewState {
  const reviewCount = mistake.reviewCount + 1;
  if (grade === 'again') {
    return {
      status: 'reviewing',
      lastReview: today,
      nextReview: addDays(today, 1),
      reviewCount,
      streak: 0,
    };
  }
  if (grade === 'hard') {
    // Unsure: the same step again, but not sooner than tomorrow.
    const step = intervals[Math.min(Math.max(mistake.streak - 1, 0), intervals.length - 1)];
    const days = Math.max(1, Math.ceil(step / 2));
    return {
      status: 'reviewing',
      lastReview: today,
      nextReview: addDays(today, days),
      reviewCount,
      streak: mistake.streak,
    };
  }
  const streak = mistake.streak + 1;
  if (streak > intervals.length) {
    return { status: 'mastered', lastReview: today, nextReview: '', reviewCount, streak };
  }
  return {
    status: 'reviewing',
    lastReview: today,
    nextReview: addDays(today, intervals[streak - 1]),
    reviewCount,
    streak,
  };
}

/** New mistakes are due at once; mastered ones never. */
export function isDue(mistake: Pick<Mistake, 'status' | 'nextReview'>, today: string): boolean {
  if (mistake.status === 'mastered') return false;
  return !mistake.nextReview || mistake.nextReview <= today;
}

/** Today's review queue: most overdue first, harder first within a day, at most `limit` (0 = all). */
export function dueQueue<T extends Pick<Mistake, 'status' | 'nextReview' | 'difficulty' | 'path'>>(
  mistakes: T[],
  today: string,
  limit = 0,
): T[] {
  const due = mistakes
    .filter((m) => isDue(m, today))
    .sort(
      (a, b) =>
        a.nextReview.localeCompare(b.nextReview) ||
        b.difficulty - a.difficulty ||
        a.path.localeCompare(b.path),
    );
  return limit > 0 ? due.slice(0, limit) : due;
}
