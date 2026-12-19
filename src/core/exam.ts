import { CARD_BLOCK } from './card';
import { isDay } from './dates';
import type { Mistake } from './model';

export const EXAM_TYPE = 'mneme-exam';

/** An exam or test, kept as a note; its mistakes link to it through their `exam` property. */
export interface Exam {
  path: string;
  /** The note's name, which mistakes link to. */
  name: string;
  student: string;
  subject: string;
  date: string;
  score: number | null;
  fullScore: number | null;
}

export interface NewExam {
  name: string;
  student: string;
  subject: string;
  date: string;
  score: number | null;
  fullScore: number | null;
}

const asString = (value: unknown) =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
const asScore = (value: unknown) => {
  const number = typeof value === 'number' ? value : Number(asString(value));
  return asString(value) && Number.isFinite(number) ? number : null;
};
const baseName = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '');

export function readExam(path: string, fm: Record<string, unknown> | undefined): Exam | null {
  if (!fm || asString(fm.type) !== EXAM_TYPE) return null;
  const date = asString(fm.date).slice(0, 10);
  return {
    path,
    name: baseName(path),
    student: asString(fm.student),
    subject: asString(fm.subject),
    date: isDay(date) ? date : '',
    score: asScore(fm.score),
    fullScore: asScore(fm.full_score),
  };
}

const yaml = (value: string) => JSON.stringify(value);

export function examNote(input: NewExam): string {
  return [
    '---',
    `type: ${EXAM_TYPE}`,
    ...(input.student ? [`student: ${yaml(input.student)}`] : []),
    `subject: ${yaml(input.subject)}`,
    `date: ${input.date}`,
    `score: ${input.score ?? '""'}`,
    `full_score: ${input.fullScore ?? '""'}`,
    '---',
    '',
    CARD_BLOCK,
    '',
    '## 失分分析',
    '',
    '',
    '## 改进计划',
    '',
  ].join('\n');
}

/** The link a mistake stores: a wikilink, so renaming the exam note updates it. */
export function examLink(name: string): string {
  return `[[${name}]]`;
}

/** The exam name in an `exam` property: `[[name]]`, `[[path/name|alias]]` or plain text. */
export function examNameOf(value: unknown): string {
  const text = asString(value);
  const link = /^\[\[([^\]|#]+)/.exec(text);
  return baseName((link ? link[1] : text).trim());
}

export function examMistakes(exam: Exam, mistakes: Mistake[]): Mistake[] {
  // Two students may each have an exam of the same name; unassigned notes match either.
  return mistakes.filter(
    (m) => m.exam === exam.name && (!exam.student || !m.student || m.student === exam.student),
  );
}

/** Score as a share of full marks, 0–100, or null when either is missing. */
export function scorePercent(exam: Pick<Exam, 'score' | 'fullScore'>): number | null {
  if (exam.score === null || !exam.fullScore) return null;
  return Math.round((exam.score / exam.fullScore) * 100);
}

/** Each subject's scored exams in date order, for trend charts. */
export function scoreTrends(exams: Exam[]): { subject: string; exams: Exam[] }[] {
  const bySubject = new Map<string, Exam[]>();
  for (const exam of exams) {
    if (scorePercent(exam) === null || !exam.date) continue;
    const subject = exam.subject || '其他';
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), exam]);
  }
  return [...bySubject]
    .map(([subject, list]) => ({
      subject,
      exams: list.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject, 'zh'));
}
