import type { Mistake } from './model';

/**
 * Which student's mistakes are shown. With no students configured the book is single-user and
 * shows everything. Notes without a student, e.g. from before students were set up, show for
 * every student until one is assigned.
 */
export interface StudentScope {
  students: string[];
  current: string;
}

export function inScope(mistake: Pick<Mistake, 'student'>, scope: StudentScope): boolean {
  return !scope.students.length || !mistake.student || mistake.student === scope.current;
}

/** The current student, or '' in single-user mode; falls back to the first when unknown. */
export function currentStudent(students: string[], saved: string): string {
  if (!students.length) return '';
  return students.includes(saved) ? saved : students[0];
}
