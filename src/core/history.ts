import type { ReviewGrade } from './review';

/** One review, kept in the note as `YYYY-MM-DD:grade` so it stays readable and syncs with the vault. */
export interface HistoryEntry {
  day: string;
  grade: ReviewGrade;
}

/** Entries kept per note; older ones are dropped. */
export const HISTORY_LIMIT = 50;

const GRADES: ReviewGrade[] = ['again', 'hard', 'good'];

export function parseHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: HistoryEntry[] = [];
  for (const item of value) {
    const match = typeof item === 'string' ? /^(\d{4}-\d{2}-\d{2}):(\w+)$/.exec(item.trim()) : null;
    if (match && GRADES.includes(match[2] as ReviewGrade)) {
      entries.push({ day: match[1], grade: match[2] as ReviewGrade });
    }
  }
  return entries;
}

/** The history with one more review, oldest first, capped at HISTORY_LIMIT. */
export function appendHistory(value: unknown, entry: HistoryEntry): string[] {
  return [...parseHistory(value), entry].slice(-HISTORY_LIMIT).map((e) => `${e.day}:${e.grade}`);
}
