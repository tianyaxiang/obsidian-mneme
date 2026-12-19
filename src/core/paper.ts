import { ANSWER_LAYOUTS } from './answerLayouts';
import { gradingSection, PAPER_TYPE } from './grading';
import { numberedLines } from './text';
import type { Mistake, SectionKey } from './model';
import { questionType, typeRank } from './questionTypes';

export type AnswerPlacement = keyof typeof ANSWER_LAYOUTS;

/** Where a question starts in a paper; the printer boxes everything up to the next one. */
export const QUESTION_START = '<div class="mneme-question-start"></div>';

export interface PaperOptions {
  title: string;
  /** Adds a 姓名/班级/得分 line under the title. */
  studentLine: boolean;
  /** Filled into the 姓名 blank; empty leaves it to be written by hand. */
  studentName?: string;
  answers: AnswerPlacement;
  includeAnalysis: boolean;
  /** Leaves each question the working space of its type, instead of `answerSpace`. */
  spaceByType: boolean;
  /** Blank lines left under each question for working; 0 leaves none. */
  answerSpace: number;
  showSource: boolean;
  groupBySubject: boolean;
  /** Groups questions by type in exam order: 单选题, 填空题, 解答题… */
  groupByType: boolean;
  shuffle: boolean;
  /** A box under each question for writing the correction. */
  correctionBox: boolean;
  /** Printed columns: 2 saves paper, like most exam papers. */
  columns: 1 | 2;
  /** A first page: title, counts per subject, main causes and a list of the questions. */
  cover: boolean;
  /** 举一反三: similar mistakes added after each chosen one. */
  variants: number;
}

export const DEFAULT_PAPER: PaperOptions = {
  title: '错题重练',
  studentLine: true,
  answers: 'end',
  includeAnalysis: true,
  spaceByType: true,
  answerSpace: 4,
  showSource: false,
  groupBySubject: true,
  groupByType: true,
  shuffle: false,
  correctionBox: false,
  columns: 1,
  cover: false,
  variants: 0,
};

export interface PaperItem {
  mistake: Mistake;
  sections: Record<SectionKey, string>;
}

export interface PaperGroup {
  /** Empty when not grouped by subject. */
  subject: string;
  /** Each with an empty `qtype` when not grouped by type. */
  types: { qtype: string; items: PaperItem[] }[];
}

const CHINESE_NUMBERS = '一二三四五六七八九十';
const chineseNumber = (index: number) => (index < 10 ? CHINESE_NUMBERS[index] : String(index + 1));

/** Fisher–Yates with an injectable random source, so tests are repeatable. */
export function shuffled<T>(items: T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Splits items by key, keeping first-appearance order of keys and items. */
function groupBy(items: PaperItem[], key: (item: PaperItem) => string) {
  const groups = new Map<string, PaperItem[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups];
}

/** Items in paper order: by subject (first appearance), then by type (exam order). */
export function orderItems(
  items: PaperItem[],
  options: PaperOptions,
  random = Math.random,
): PaperGroup[] {
  const ordered = options.shuffle ? shuffled(items, random) : [...items];
  const subjects = options.groupBySubject
    ? groupBy(ordered, (item) => item.mistake.subject || '其他')
    : [['', ordered] as [string, PaperItem[]]];
  return subjects.map(([subject, subjectItems]) => ({
    subject,
    types: options.groupByType
      ? groupBy(subjectItems, (item) => questionType(item.mistake.qtype).label)
          .sort((a, b) => typeRank(a[0]) - typeRank(b[0]))
          .map(([qtype, typeItems]) => ({ qtype, items: typeItems }))
      : [{ qtype: '', items: subjectItems }],
  }));
}

/** Counts per subject, the main causes and the questions in paper order, then a page break. */
function coverPage(groups: PaperGroup[]): string[] {
  const ordered = groups.flatMap((g) => g.types.flatMap((t) => t.items));
  const count = (values: string[]) => {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  };
  const line = (entries: [string, number][]) => entries.map(([k, n]) => `${k} ${n} 题`).join('　');
  const subjects = count(ordered.map((i) => i.mistake.subject || '其他'));
  const reasons = count(ordered.flatMap((i) => i.mistake.reasons)).slice(0, 5);
  return [
    `**学科：** ${line(subjects)}`,
    '',
    ...(reasons.length ? [`**主要错因：** ${line(reasons)}`, ''] : []),
    '**目录**',
    '',
    ...ordered.map((i, index) => {
      const m = i.mistake;
      return `${index + 1}. ${[m.subject, m.qtype, m.chapter].filter(Boolean).join(' · ') || m.title}`;
    }),
    '',
    '<div class="mneme-page-break"></div>',
    '',
  ];
}

/**
 * The markdown of a printable paper: plain markdown with a few classed divs, so it reads well as
 * a note and prints with page breaks and working space.
 */
export function buildPaper(
  items: PaperItem[],
  options: PaperOptions,
  date: string,
  random = Math.random,
): string {
  const layout = ANSWER_LAYOUTS[options.answers] ?? ANSWER_LAYOUTS.end;
  const meta = [`日期：${date}`, `共 ${items.length} 题`];
  if (options.studentLine)
    meta.unshift(`姓名：${options.studentName || '________'}`, '班级：________', '得分：________');
  const out = [
    '---',
    `type: ${PAPER_TYPE}`,
    `created: ${date}`,
    'graded: ""',
    '---',
    '',
    `# ${options.title || DEFAULT_PAPER.title}`,
    '',
    `<div class="mneme-paper-meta">${meta.map((m) => `<span>${m}</span>`).join('')}</div>`,
    '',
  ];

  const numbered: { item: PaperItem; number: number }[] = [];
  const groups = orderItems(items, options, random);
  if (options.cover) out.push(...coverPage(groups));
  // Exam style: 一、 for the top level, （一） for types inside a subject.
  let section = 0;
  for (const group of groups) {
    if (group.subject) out.push(`## ${chineseNumber(section++)}、${group.subject}`, '');
    group.types.forEach((typeGroup, index) => {
      if (typeGroup.qtype) {
        const heading = group.subject
          ? `### （${chineseNumber(index)}）${typeGroup.qtype}`
          : `## ${chineseNumber(section++)}、${typeGroup.qtype}`;
        out.push(heading, '');
      }
      for (const item of typeGroup.items) {
        const number = numbered.length + 1;
        numbered.push({ item, number });
        const source =
          options.showSource && item.mistake.source ? `（${item.mistake.source}）` : '';
        const mark = questionType(item.mistake.qtype).mark ?? '';
        // Markdown inside an HTML block is not rendered, so a question is marked where it starts
        // and the printer gathers it into one box that does not split across pages.
        const label = `**${number}.** ${source}`;
        const question = item.sections.question || `![[${item.mistake.path}#题目]]`;
        out.push(QUESTION_START, '');
        // The number starts the question's first paragraph, as on a printed paper; a question
        // that opens with a block (list, table, code, quote, display math) would break if prefixed.
        out.push(...numberedLines(label, question));
        if (mark) out.push(`<div class="mneme-mark">${mark}</div>`, '');
        out.push(...layout.afterQuestion(item, number, options));
        if (options.correctionBox) out.push('<div class="mneme-correction">订正：</div>', '');
      }
    });
  }
  out.push(...layout.afterPaper(numbered, options));
  out.push(
    '',
    ...gradingSection(
      numbered.map(({ item, number }) => ({
        number,
        path: item.mistake.path,
        title: item.mistake.title,
      })),
    ),
  );
  return `${out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()}\n`;
}

/**
 * The start of a paper, up to `limit` questions, for a preview that stays quick with a big paper.
 * Saving and printing use the whole paper.
 */
export function previewPart(markdown: string, limit: number): { markdown: string; total: number } {
  const starts: number[] = [];
  for (
    let at = markdown.indexOf(QUESTION_START);
    at >= 0;
    at = markdown.indexOf(QUESTION_START, at + 1)
  ) {
    starts.push(at);
  }
  if (starts.length <= limit) return { markdown, total: starts.length };
  const note = `<div class="mneme-preview-more">预览只显示前 ${limit} 题；保存和打印包含全部 ${starts.length} 题。</div>`;
  return {
    markdown: `${markdown.slice(0, starts[limit]).trimEnd()}\n\n${note}\n`,
    total: starts.length,
  };
}
