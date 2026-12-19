/**
 * One-click actions on the selected mistakes. Add an entry to offer a new one; the library's
 * selection bar lists them.
 */
export interface BatchAction {
  label: string;
  /** Asked before applying, for actions that are hard to undo. */
  confirm?: string;
  apply(fm: Record<string, unknown>, today: string): void;
}

export const BATCH_ACTIONS = {
  mastered: {
    label: '标记为已掌握',
    apply: (fm) => {
      fm.status = 'mastered';
      fm.next_review = '';
    },
  },
  reset: {
    label: '重新开始复习',
    confirm: '复习进度将清零，这些题今天起重新按间隔复习。',
    apply: (fm, today) => {
      fm.status = 'new';
      fm.next_review = today;
      fm.streak = 0;
    },
  },
  dueToday: {
    label: '今天复习',
    apply: (fm, today) => {
      if (fm.status === 'mastered') fm.status = 'reviewing';
      fm.next_review = today;
    },
  },
} satisfies Record<string, BatchAction>;
