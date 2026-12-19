import { CARD_BLOCK } from './card';
import { isDay } from './dates';
import { examLink, examNameOf } from './exam';
import { parseHistory } from './history';
import { SECTIONS, type Mistake, type MistakeStatus, type SectionKey } from './model';
import { normalizeText } from './text';

export interface NewMistake {
  /** Exam note name; written as a wikilink. */
  exam?: string;
  /** Written only when set, so single-user notes stay as before. */
  student: string;
  subject: string;
  grade: string;
  chapter: string;
  qtype: string;
  knowledge: string[];
  source: string;
  reasons: string[];
  difficulty: number;
  question: string;
  wrong: string;
  answer: string;
  analysis: string;
}

const yamlString = (value: string) => JSON.stringify(value);
const yamlList = (values: string[]) => `[${values.map(yamlString).join(', ')}]`;

/** The markdown of a new mistake note: frontmatter plus one heading per section. */
export function mistakeNote(input: NewMistake, today: string): string {
  const lines = [
    '---',
    'type: mistake',
    ...(input.student ? [`student: ${yamlString(input.student)}`] : []),
    `subject: ${yamlString(input.subject)}`,
    `grade: ${yamlString(input.grade)}`,
    `chapter: ${yamlString(input.chapter)}`,
    `qtype: ${yamlString(input.qtype)}`,
    `knowledge: ${yamlList(input.knowledge)}`,
    `source: ${yamlString(input.source)}`,
    ...(input.exam ? [`exam: ${yamlString(examLink(input.exam))}`] : []),
    `reason: ${yamlList(input.reasons)}`,
    `difficulty: ${Math.min(5, Math.max(1, Math.round(input.difficulty) || 3))}`,
    'status: new',
    `created: ${today}`,
    'last_review: ""',
    `next_review: ${today}`,
    'review_count: 0',
    'streak: 0',
    '---',
    '',
    CARD_BLOCK,
    '',
  ];
  const body: Record<SectionKey, string> = {
    question: input.question,
    wrong: input.wrong,
    answer: input.answer,
    analysis: input.analysis,
    reflection: '',
  };
  for (const key of Object.keys(SECTIONS) as SectionKey[]) {
    lines.push(`## ${SECTIONS[key]}`, '', normalizeText(body[key]).trim(), '');
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** The sections of a mistake note by key; headings that are missing give empty strings. */
export function parseSections(markdown: string): Record<SectionKey, string> {
  const text = normalizeText(markdown).replace(/^---\n[\s\S]*?\n---(\n|$)/, '');
  const byHeading = new Map<string, string[]>();
  let current: string[] | null = null;
  // The open fence, e.g. "````": only a fence of the same character, at least as long, closes it.
  let fence = '';
  for (const line of text.split('\n')) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? '';
    const wasFence = !!fence;
    if (!fence && marker) fence = marker;
    else if (
      fence &&
      marker &&
      marker[0] === fence[0] &&
      marker.length >= fence.length &&
      !line.trim().slice(marker.length).trim()
    )
      fence = '';
    const heading = wasFence || fence ? null : /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      current = [];
      byHeading.set(heading[1], current);
    } else if (current) {
      current.push(line);
    }
  }
  const result = {} as Record<SectionKey, string>;
  for (const key of Object.keys(SECTIONS) as SectionKey[]) {
    result[key] = (byHeading.get(SECTIONS[key]) ?? []).join('\n').trim();
  }
  return result;
}

/**
 * Replaces the body of one `## <heading>` section in a mistake note (ignoring headings inside
 * fenced code blocks), or appends the section at the end if missing. Preserves frontmatter and
 * other sections untouched.
 */
export function replaceSection(markdown: string, key: SectionKey, content: string): string {
  const normalized = normalizeText(markdown);
  const fmMatch = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(normalized);
  const frontmatter = fmMatch ? fmMatch[0] : '';
  const body = fmMatch ? normalized.slice(frontmatter.length) : normalized;
  const target = SECTIONS[key];
  const lines = body.split('\n');
  let fence = '';
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? '';
    const wasFence = !!fence;
    if (!fence && marker) fence = marker;
    else if (
      fence &&
      marker &&
      marker[0] === fence[0] &&
      marker.length >= fence.length &&
      !line.trim().slice(marker.length).trim()
    ) {
      fence = '';
    }
    const heading = wasFence || fence ? null : /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    if (start >= 0) {
      end = i;
      break;
    }
    if (heading[1] === target) start = i;
  }
  const clean = normalizeText(content).trim();
  const replacement = clean ? [`## ${target}`, '', clean, ''] : [`## ${target}`, ''];
  if (start >= 0) {
    lines.splice(start, end - start, ...replacement);
  } else {
    if (lines.length && lines[lines.length - 1].trim()) lines.push('');
    lines.push(...replacement);
  }
  const joined = `${frontmatter}${lines.join('\n')}`.replace(/\n{3,}/g, '\n\n');
  return `${joined.trimEnd()}\n`;
}

const asString = (value: unknown) =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
const asList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.map(asString).filter(Boolean)
    : asString(value)
      ? asString(value)
          .split(/[,，、]/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
const asNumber = (value: unknown, fallback: number) => {
  const number = typeof value === 'number' ? value : Number(asString(value));
  return Number.isFinite(number) ? number : fallback;
};
const asDay = (value: unknown) => {
  const text = asString(value).slice(0, 10);
  return isDay(text) ? text : '';
};

/** A mistake from a note's frontmatter, or null when the note is not one. */
export function readMistake(
  path: string,
  frontmatter: Record<string, unknown> | undefined,
  typeValue = 'mistake',
): Mistake | null {
  if (!frontmatter || asString(frontmatter.type) !== typeValue) return null;
  const status = asString(frontmatter.status);
  const name = path.split('/').pop() ?? path;
  return {
    path,
    title: name.replace(/\.md$/i, ''),
    student: asString(frontmatter.student),
    subject: asString(frontmatter.subject),
    grade: asString(frontmatter.grade),
    chapter: asString(frontmatter.chapter),
    qtype: asString(frontmatter.qtype),
    knowledge: asList(frontmatter.knowledge),
    source: asString(frontmatter.source),
    exam: examNameOf(frontmatter.exam),
    reasons: asList(frontmatter.reason),
    difficulty: asNumber(frontmatter.difficulty, 3),
    status: (['new', 'reviewing', 'mastered'].includes(status) ? status : 'new') as MistakeStatus,
    created: asDay(frontmatter.created),
    lastReview: asDay(frontmatter.last_review),
    nextReview: asDay(frontmatter.next_review),
    reviewCount: asNumber(frontmatter.review_count, 0),
    streak: asNumber(frontmatter.streak, 0),
    history: parseHistory(frontmatter.history),
    sample: frontmatter.sample === true,
  };
}
