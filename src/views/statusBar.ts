import type { Mneme } from '../mneme';
import { isDue } from '../core/review';
import { today } from '../services/mistakeRepository';

/** "错题待复习 N" in the status bar (desktop only); a click starts the review. Hidden when nothing is due. */
export class DueStatus {
  constructor(
    private el: HTMLElement,
    private mneme: Mneme,
  ) {
    el.addClass('mneme-status-bar', 'mod-clickable');
    el.setAttr('aria-label', '开始复习今日错题');
    el.addEventListener('click', () => mneme.startReview());
  }

  private dueCount(): number {
    const day = today();
    return this.mneme.repository.scoped().filter((m) => isDue(m, day)).length;
  }

  update(): void {
    const count = this.dueCount();
    const student = this.mneme.settings.currentStudent;
    this.el.setText(`${student ? `${student} · ` : ''}错题待复习 ${count}`);
    this.el.toggle(count > 0);
  }
}
