import type { App } from 'obsidian';
import { appendHistory } from '../core/history';
import type { Mistake } from '../core/model';
import { review, type ReviewGrade } from '../core/review';
import { today, type MistakeRepository } from './mistakeRepository';

/** Frontmatter fields captured before a review so an accidental keypress can be undone cleanly. */
export interface ReviewSnapshot {
  status: unknown;
  lastReview: unknown;
  nextReview: unknown;
  reviewCount: unknown;
  streak: unknown;
  history: unknown;
}

export interface GradeOutcome {
  snapshot: ReviewSnapshot;
  /** True when this review moved the mistake into `mastered` for the first time. */
  graduated: boolean;
}

const cloneHistory = (value: unknown): unknown =>
  Array.isArray(value) ? (value as unknown[]).slice() : value;

/** Records review results in the notes' frontmatter, and can undo a just-saved review. */
export class ReviewService {
  constructor(
    private app: App,
    private repository: MistakeRepository,
    private intervals: () => number[],
  ) {}

  async grade(mistake: Mistake, grade: ReviewGrade): Promise<GradeOutcome | null> {
    const file = this.repository.file(mistake.path);
    if (!file) return null;
    let outcome: GradeOutcome | null = null;
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      const snapshot: ReviewSnapshot = {
        status: fm.status,
        lastReview: fm.last_review,
        nextReview: fm.next_review,
        reviewCount: fm.review_count,
        streak: fm.streak,
        history: cloneHistory(fm.history),
      };
      // From the note as it is now: the index may not have caught up with a review just saved.
      const count = (value: unknown, fallback: number) =>
        typeof value === 'number' && Number.isFinite(value) ? value : fallback;
      const wasMastered = fm.status === 'mastered';
      const state = review(
        {
          reviewCount: count(fm.review_count, mistake.reviewCount),
          streak: count(fm.streak, mistake.streak),
        },
        grade,
        today(),
        this.intervals(),
      );
      fm.status = state.status;
      fm.last_review = state.lastReview;
      fm.next_review = state.nextReview;
      fm.review_count = state.reviewCount;
      fm.streak = state.streak;
      fm.history = appendHistory(fm.history, { day: state.lastReview, grade });
      outcome = { snapshot, graduated: !wasMastered && state.status === 'mastered' };
    });
    return outcome;
  }

  /** Restores the frontmatter fields saved before a review. */
  async restore(mistake: Mistake, snapshot: ReviewSnapshot): Promise<void> {
    const file = this.repository.file(mistake.path);
    if (!file) return;
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      const setOrDelete = (key: string, value: unknown) => {
        if (value === undefined) delete fm[key];
        else fm[key] = value;
      };
      setOrDelete('status', snapshot.status);
      setOrDelete('last_review', snapshot.lastReview);
      setOrDelete('next_review', snapshot.nextReview);
      setOrDelete('review_count', snapshot.reviewCount);
      setOrDelete('streak', snapshot.streak);
      setOrDelete('history', cloneHistory(snapshot.history));
    });
  }
}
