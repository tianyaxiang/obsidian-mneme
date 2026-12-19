import { normalizeText } from './text';

/**
 * 批改回填: a saved paper ends with a checklist of its questions. Ticking the ones done right and
 * running the grading command records every result as a review.
 */
export const GRADING_HEADING = '批改';
export const PAPER_TYPE = 'mneme-paper';

export interface GradingLine {
  /** Vault path of the mistake note, as linked in the list. */
  path: string;
  correct: boolean;
}

/** The checklist written into a paper: one line per question, in paper order. */
export function gradingSection(
  questions: { number: number; path: string; title: string }[],
): string[] {
  return [
    `## ${GRADING_HEADING}`,
    '',
    '> 勾选做对的题，然后运行命令“按批改结果更新复习”。未勾选的视为做错。',
    '',
    ...questions.map((q) => `- [ ] ${q.number}. [[${q.path}|${q.title}]]`),
    '',
  ];
}

/** The results in a paper's grading checklist; lines that are not question links are skipped. */
export function parseGrading(markdown: string): GradingLine[] {
  const text = normalizeText(markdown);
  const start = text.search(new RegExp(`^##\\s+${GRADING_HEADING}\\s*$`, 'm'));
  if (start < 0) return [];
  const lines: GradingLine[] = [];
  for (const line of text.slice(start).split('\n').slice(1)) {
    if (/^#{1,2}\s/.test(line)) break;
    const match = /^\s*[-*]\s+\[(.)\]\s+.*?\[\[([^\]|#]+)/.exec(line);
    if (match) lines.push({ path: match[2].trim(), correct: match[1].toLowerCase() === 'x' });
  }
  return lines;
}

/** The part of a paper that is printed: no frontmatter, no grading checklist. */
export function printablePaper(markdown: string): string {
  const text = normalizeText(markdown)
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .trimStart();
  const start = text.search(new RegExp(`^##\\s+${GRADING_HEADING}\\s*$`, 'm'));
  return start < 0 ? text : `${text.slice(0, start).trimEnd()}\n`;
}
