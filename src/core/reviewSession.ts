import { addDays } from './dates';
import type { Mistake } from './model';
import { review, type ReviewGrade } from './review';

export interface SessionCard {
  mistake: Mistake;
  /** A second look at a card answered 还是不会 this session: practised, not recorded again. */
  practice: boolean;
}

export interface SessionResult {
  mistake: Mistake;
  grade: ReviewGrade;
  seconds: number;
  graduated?: boolean;
}

export interface UndoStep {
  card: SessionCard;
  action: 'answer' | 'skip';
  grade?: ReviewGrade;
  saved: boolean;
}

/**
 * One review session: the queue, where the student is, and what they answered. Cards answered
 * 还是不会 come back once at the end, as in Anki's relearning step. Supports undoing the last step.
 */
export class ReviewSession {
  private cards: SessionCard[];
  private position = 0;
  readonly results: SessionResult[] = [];
  /** Answers on practice cards: counted in a practice-only session's summary, never saved. */
  private readonly practiced: SessionResult[] = [];
  private readonly history: (UndoStep & { requeued: boolean })[] = [];
  skipped = 0;

  /** `practice`: nothing in this session is recorded, e.g. a second round right after the first. */
  constructor(mistakes: Mistake[], practice = false) {
    this.cards = mistakes.map((mistake) => ({ mistake, practice }));
  }

  get current(): SessionCard | null {
    return this.cards[this.position] ?? null;
  }

  /** 1-based position and total, counting relearning cards added so far. */
  get progress(): { done: number; total: number } {
    return { done: this.position, total: this.cards.length };
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  /** Records the current card and moves on; returns whether the result should be saved. */
  answer(grade: ReviewGrade, seconds: number, graduated = false): boolean {
    const card = this.current;
    if (!card) return false;
    this.position++;
    if (card.practice) {
      this.practiced.push({ mistake: card.mistake, grade, seconds, graduated: false });
      this.history.push({ card, action: 'answer', grade, saved: false, requeued: false });
      return false;
    }
    this.results.push({ mistake: card.mistake, grade, seconds, graduated });
    const requeued = grade === 'again';
    if (requeued) this.cards.push({ mistake: card.mistake, practice: true });
    this.history.push({ card, action: 'answer', grade, saved: true, requeued });
    return true;
  }

  skip(): void {
    const card = this.current;
    if (!card) return;
    this.position++;
    this.skipped++;
    this.history.push({ card, action: 'skip', saved: false, requeued: false });
  }

  /** Reverts the last answer or skip so the user can fix an accidental keypress. */
  undo(): UndoStep | null {
    const last = this.history.pop();
    if (!last) return null;
    this.position = Math.max(0, this.position - 1);
    if (last.action === 'skip') {
      this.skipped = Math.max(0, this.skipped - 1);
    } else if (last.saved) {
      this.results.pop();
      if (last.requeued) this.cards.pop();
    } else {
      this.practiced.pop();
    }
    return { card: last.card, action: last.action, grade: last.grade, saved: last.saved };
  }

  get finished(): boolean {
    return !this.current;
  }

  summary() {
    // A practice-only session reports its practice; otherwise the recorded results count.
    const results = this.results.length ? this.results : this.practiced;
    const count = (grade: ReviewGrade) => results.filter((r) => r.grade === grade).length;
    const answered = results.length;
    return {
      answered,
      good: count('good'),
      hard: count('hard'),
      again: count('again'),
      skipped: this.skipped,
      graduated: results.filter((r) => r.graduated).length,
      accuracy: answered ? Math.round((count('good') / answered) * 100) : 0,
      seconds: results.reduce((sum, r) => sum + r.seconds, 0),
      /** Not yet sure of: worth another round or a paper. */
      weak: results.filter((r) => r.grade !== 'good').map((r) => r.mistake),
    };
  }
}

/** When a grade would bring the card back, for the label on its button. */
export function nextReviewLabel(
  mistake: Pick<Mistake, 'reviewCount' | 'streak'>,
  grade: ReviewGrade,
  today: string,
  intervals?: number[],
): string {
  const next = review(mistake, grade, today, intervals);
  if (next.status === 'mastered') return '已掌握';
  if (next.nextReview === addDays(today, 1)) return '明天';
  const days = Math.round((Date.parse(next.nextReview) - Date.parse(today)) / 86_400_000);
  return `${days} 天后`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(s / 60);
  return minutes ? `${minutes} 分 ${s % 60} 秒` : `${s} 秒`;
}
