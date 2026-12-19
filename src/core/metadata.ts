import { examLink } from './exam';
import type { Mistake } from './model';

/** The descriptive fields of a mistake, as edited in forms; review state is not among them. */
export interface MistakeMeta {
  student: string;
  subject: string;
  grade: string;
  qtype: string;
  chapter: string;
  knowledge: string[];
  source: string;
  exam?: string;
  reasons: string[];
  difficulty: number;
}

export function metaOf(m: Mistake): MistakeMeta {
  return {
    student: m.student,
    subject: m.subject,
    grade: m.grade,
    qtype: m.qtype,
    chapter: m.chapter,
    knowledge: [...m.knowledge],
    source: m.source,
    exam: m.exam,
    reasons: [...m.reasons],
    difficulty: m.difficulty,
  };
}

/** Frontmatter keys of each field. */
const KEYS: Record<keyof MistakeMeta, string> = {
  student: 'student',
  subject: 'subject',
  grade: 'grade',
  qtype: 'qtype',
  chapter: 'chapter',
  knowledge: 'knowledge',
  source: 'source',
  exam: 'exam',
  reasons: 'reason',
  difficulty: 'difficulty',
};

const clampDifficulty = (value: number) => Math.min(5, Math.max(1, Math.round(value) || 3));

/** Writes every field into frontmatter, replacing what was there. */
export function writeMeta(fm: Record<string, unknown>, meta: MistakeMeta): void {
  for (const key of Object.keys(KEYS) as (keyof MistakeMeta)[]) {
    if (key === 'exam') {
      if (meta.exam === undefined) continue;
      if (meta.exam.trim()) fm.exam = examLink(meta.exam.trim());
      else delete fm.exam;
      continue;
    }
    fm[KEYS[key]] = key === 'difficulty' ? clampDifficulty(meta.difficulty) : meta[key];
  }
  // Single-user books keep notes free of an empty student field.
  if (!meta.student) delete fm.student;
}

/**
 * A batch edit: text fields that are set replace, list fields that are set are added to what each
 * note has, and fields left empty stay as they are.
 */
export type MetaPatch = Partial<MistakeMeta>;

/** A list as readMistake reads it: YAML lists, or text separated by commas or 、. */
const asList = (value: unknown): string[] => {
  const items = Array.isArray(value)
    ? value.filter((v) => typeof v === 'string' || typeof v === 'number').map(String)
    : typeof value === 'string' || typeof value === 'number'
      ? String(value).split(/[,，、]/)
      : [];
  return items.map((v) => v.trim()).filter(Boolean);
};

export function applyPatch(fm: Record<string, unknown>, patch: MetaPatch): void {
  for (const key of Object.keys(patch) as (keyof MistakeMeta)[]) {
    const value = patch[key];
    const unset =
      value === undefined ||
      value === '' ||
      (Array.isArray(value) && !value.length) ||
      // A difficulty of 0 is the form's "leave as is".
      (key === 'difficulty' && !value);
    if (unset) continue;
    if (key === 'exam') {
      fm.exam = examLink(String(value).trim());
      continue;
    }
    if (Array.isArray(value)) {
      const current = asList(fm[KEYS[key]]);
      fm[KEYS[key]] = [...current, ...value.filter((v) => !current.includes(v))];
    } else {
      fm[KEYS[key]] = key === 'difficulty' ? clampDifficulty(value as number) : value;
    }
  }
}
