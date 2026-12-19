import type { Mneme } from '../mneme';

/**
 * A "学生：…" dropdown for headers. Renders nothing in a single-user book. Switching saves the
 * choice and redraws every view, so the whole book follows the selected student.
 */
export function renderStudentSwitcher(container: HTMLElement, mneme: Mneme): void {
  const { students, currentStudent } = mneme.settings;
  if (!students.length) return;
  const select = container.createEl('select', {
    cls: 'dropdown mneme-student-switcher',
    attr: { 'aria-label': '切换学生' },
  });
  for (const s of students) select.createEl('option', { value: s, text: `学生：${s}` });
  select.value = currentStudent;
  select.addEventListener('change', () => void mneme.switchStudent(select.value));
}
