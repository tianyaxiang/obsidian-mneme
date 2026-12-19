import { DEFAULT_GRADES, DEFAULT_REASONS, DEFAULT_SUBJECTS } from './core/model';
import { DEFAULT_PAPER, type PaperOptions } from './core/paper';
import { DEFAULT_INTERVALS } from './core/review';
import { currentStudent } from './core/students';

export interface MnemeSettings {
  /** Vault folder of mistake notes; one subfolder per subject. Vault paths always use `/`. */
  folder: string;
  /** Vault folder of saved papers. */
  paperFolder: string;
  subjects: string[];
  grades: string[];
  reasons: string[];
  intervals: number[];
  /** Most questions in one review session; 0 for no cap. */
  dailyLimit: number;
  paper: PaperOptions;
  /** Students sharing the vault; empty for a single-user book. */
  students: string[];
  currentStudent: string;
}

export const DEFAULT_SETTINGS: MnemeSettings = {
  folder: '错题库',
  paperFolder: '错题库/组卷',
  subjects: DEFAULT_SUBJECTS,
  grades: DEFAULT_GRADES,
  reasons: DEFAULT_REASONS,
  intervals: DEFAULT_INTERVALS,
  dailyLimit: 20,
  paper: DEFAULT_PAPER,
  students: [],
  currentStudent: '',
};

const strings = (value: unknown, fallback: string[]) =>
  Array.isArray(value) && value.every((v) => typeof v === 'string') && value.length
    ? value
    : fallback;

const folder = (value: unknown, fallback: string) =>
  typeof value === 'string' && value.trim()
    ? value
        .trim()
        .replace(/\\/g, '/')
        .replace(/^\/+|\/+$/g, '') || fallback
    : fallback;

export function normalizeSettings(saved: unknown): MnemeSettings {
  const data = (saved && typeof saved === 'object' ? saved : {}) as Partial<MnemeSettings>;
  const intervals = Array.isArray(data.intervals)
    ? data.intervals.filter((n) => typeof n === 'number' && n > 0)
    : [];
  const students = Array.isArray(data.students)
    ? [
        ...new Set(
          data.students
            .filter((s): s is string => typeof s === 'string' && !!s.trim())
            .map((s) => s.trim()),
        ),
      ]
    : [];
  return {
    folder: folder(data.folder, DEFAULT_SETTINGS.folder),
    paperFolder: folder(data.paperFolder, DEFAULT_SETTINGS.paperFolder),
    subjects: strings(data.subjects, DEFAULT_SUBJECTS),
    grades: strings(data.grades, DEFAULT_GRADES),
    reasons: strings(data.reasons, DEFAULT_REASONS),
    intervals: intervals.length ? intervals : DEFAULT_INTERVALS,
    dailyLimit:
      typeof data.dailyLimit === 'number' && data.dailyLimit >= 0
        ? Math.floor(data.dailyLimit)
        : DEFAULT_SETTINGS.dailyLimit,
    paper: { ...DEFAULT_PAPER, ...(data.paper ?? {}) },
    students,
    currentStudent: currentStudent(
      students,
      typeof data.currentStudent === 'string' ? data.currentStudent : '',
    ),
  };
}
