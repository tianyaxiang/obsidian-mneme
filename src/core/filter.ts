import type { Mistake, MistakeStatus } from './model';
import { isDue } from './review';

export interface MistakeFilter {
  subject: string;
  grade: string;
  qtype: string;
  /** Exam note name. */
  exam: string;
  status: MistakeStatus | '';
  reason: string;
  knowledge: string;
  search: string;
  dueOnly: boolean;
}

export const EMPTY_FILTER: MistakeFilter = {
  subject: '',
  grade: '',
  qtype: '',
  exam: '',
  status: '',
  reason: '',
  knowledge: '',
  search: '',
  dueOnly: false,
};

function matchesFilter(m: Mistake, filter: MistakeFilter, today: string, search: string): boolean {
  return (
    (!filter.subject || m.subject === filter.subject) &&
    (!filter.grade || m.grade === filter.grade) &&
    (!filter.qtype || m.qtype === filter.qtype) &&
    (!filter.exam || m.exam === filter.exam) &&
    (!filter.status || m.status === filter.status) &&
    (!filter.reason || m.reasons.includes(filter.reason)) &&
    (!filter.knowledge || m.knowledge.includes(filter.knowledge)) &&
    (!filter.dueOnly || isDue(m, today)) &&
    (!search ||
      [m.title, m.chapter, m.source, m.exam, ...m.knowledge, ...m.reasons].some((text) =>
        text.toLowerCase().includes(search),
      ))
  );
}

export function filterMistakes(
  mistakes: Mistake[],
  filter: MistakeFilter,
  today: string,
): Mistake[] {
  const search = filter.search.trim().toLowerCase();
  return mistakes
    .filter((m) => matchesFilter(m, filter, today, search))
    .sort((a, b) => b.created.localeCompare(a.created) || a.title.localeCompare(b.title));
}

/** Filters and sorts in a single pass, avoiding the extra sort done by filterMistakes + sortMistakes. */
export function queryMistakes(
  mistakes: Mistake[],
  filter: MistakeFilter,
  sort: SortKey,
  today: string,
): Mistake[] {
  const search = filter.search.trim().toLowerCase();
  return mistakes
    .filter((m) => matchesFilter(m, filter, today, search))
    .sort((SORTS[sort] ?? SORTS.newest).compare);
}

/** Number of active dropdown/toggle filters (for the fold button badge). */
export function activeDropdownFilterCount(filter: MistakeFilter): number {
  return (
    (['subject', 'grade', 'qtype', 'exam', 'reason', 'status'] as const).filter((k) => filter[k])
      .length + (filter.dueOnly ? 1 : 0)
  );
}

/** Whether any filter (including knowledge chip or search) is currently active. */
export function hasActiveFilter(filter: MistakeFilter): boolean {
  return activeDropdownFilterCount(filter) > 0 || !!filter.knowledge || !!filter.search.trim();
}

/** Library sort orders. Add an entry to offer a new one; the library lists them. */
export interface MistakeSort {
  label: string;
  compare(a: Mistake, b: Mistake): number;
}

const byTitle = (a: Mistake, b: Mistake) => a.title.localeCompare(b.title);
/** Reviews that did not stick: many reviews, short streak. */
const struggles = (m: Mistake) => m.reviewCount - m.streak;

export const SORTS = {
  newest: {
    label: '最新录入',
    compare: (a, b) => b.created.localeCompare(a.created) || byTitle(a, b),
  },
  due: {
    label: '最先到期',
    // Mastered ones, with no next review, go last.
    compare: (a, b) =>
      (a.nextReview || '9999').localeCompare(b.nextReview || '9999') || byTitle(a, b),
  },
  struggle: {
    label: '反复出错',
    compare: (a, b) => struggles(b) - struggles(a) || byTitle(a, b),
  },
  difficulty: {
    label: '难度从高到低',
    compare: (a, b) => b.difficulty - a.difficulty || byTitle(a, b),
  },
} satisfies Record<string, MistakeSort>;

export type SortKey = keyof typeof SORTS;

export function sortMistakes(mistakes: Mistake[], key: SortKey): Mistake[] {
  return [...mistakes].sort((SORTS[key] ?? SORTS.newest).compare);
}

export interface KnowledgeMastery {
  name: string;
  total: number;
  mastered: number;
}

export interface Stats {
  total: number;
  due: number;
  mastered: number;
  /** Most frequent first. */
  reasons: [string, number][];
  /** Weakest first: the lowest share mastered, then the most mistakes. */
  knowledge: KnowledgeMastery[];
}

const ranked = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

function mastery(mistakes: Mistake[]): KnowledgeMastery[] {
  const byName = new Map<string, KnowledgeMastery>();
  for (const m of mistakes) {
    for (const name of m.knowledge) {
      const entry = byName.get(name) ?? { name, total: 0, mastered: 0 };
      entry.total++;
      if (m.status === 'mastered') entry.mastered++;
      byName.set(name, entry);
    }
  }
  return [...byName.values()].sort(
    (a, b) =>
      a.mastered / a.total - b.mastered / b.total ||
      b.total - a.total ||
      a.name.localeCompare(b.name),
  );
}

export function stats(mistakes: Mistake[], today: string): Stats {
  return {
    total: mistakes.length,
    due: mistakes.filter((m) => isDue(m, today)).length,
    mastered: mistakes.filter((m) => m.status === 'mastered').length,
    reasons: ranked(mistakes.flatMap((m) => m.reasons)),
    knowledge: mastery(mistakes),
  };
}

/** Distinct non-empty values, for filter menus. */
export function distinct(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh'));
}
