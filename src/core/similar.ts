import type { Mistake } from './model';

/**
 * How alike two mistakes are, for 举一反三: shared knowledge points count most, then the chapter
 * and question type. Different subjects never match.
 */
export function similarity(a: Mistake, b: Mistake): number {
  if (a.path === b.path || a.subject !== b.subject) return 0;
  const shared = a.knowledge.filter((k) => b.knowledge.includes(k)).length;
  const chapter = a.chapter && a.chapter === b.chapter ? 2 : 0;
  // A type alone is too weak a reason to call two questions similar.
  if (!shared && !chapter) return 0;
  return shared * 3 + chapter + (a.qtype && a.qtype === b.qtype ? 1 : 0);
}

const compareScored = (a: { m: Mistake; score: number }, b: { m: Mistake; score: number }) =>
  b.score - a.score ||
  Number(a.m.status === 'mastered') - Number(b.m.status === 'mastered') ||
  a.m.path.localeCompare(b.m.path);

/**
 * Inverted index by subject + knowledge/chapter so finding similar questions across thousands of
 * mistakes stays sub-millisecond instead of scanning every note per row.
 */
export class SimilarIndex {
  private byKnowledge = new Map<string, Mistake[]>();
  private byChapter = new Map<string, Mistake[]>();

  constructor(mistakes: Mistake[]) {
    for (const m of mistakes) {
      if (m.chapter) {
        const key = `${m.subject}\0${m.chapter}`;
        const list = this.byChapter.get(key);
        if (list) list.push(m);
        else this.byChapter.set(key, [m]);
      }
      for (const k of new Set(m.knowledge)) {
        const key = `${m.subject}\0${k}`;
        const list = this.byKnowledge.get(key);
        if (list) list.push(m);
        else this.byKnowledge.set(key, [m]);
      }
    }
  }

  find(target: Mistake, limit = 5): Mistake[] {
    if (!target.knowledge.length && !target.chapter) return [];
    const candidates = new Map<string, Mistake>();
    if (target.chapter) {
      for (const m of this.byChapter.get(`${target.subject}\0${target.chapter}`) ?? []) {
        if (m.path !== target.path) candidates.set(m.path, m);
      }
    }
    for (const k of target.knowledge) {
      for (const m of this.byKnowledge.get(`${target.subject}\0${k}`) ?? []) {
        if (m.path !== target.path) candidates.set(m.path, m);
      }
    }
    if (!candidates.size) return [];
    const scored: { m: Mistake; score: number }[] = [];
    for (const m of candidates.values()) {
      const score = similarity(target, m);
      if (score > 0) scored.push({ m, score });
    }
    scored.sort(compareScored);
    return scored.slice(0, limit).map(({ m }) => m);
  }
}

/** The mistakes most like `target`, unmastered ones first among equals. */
export function similarMistakes(target: Mistake, all: Mistake[], limit = 5): Mistake[] {
  return all
    .map((m) => ({ m, score: similarity(target, m) }))
    .filter(({ score }) => score > 0)
    .sort(compareScored)
    .slice(0, limit)
    .map(({ m }) => m);
}

/** The chosen mistakes, each followed by up to `perQuestion` similar ones not already chosen. */
export function withVariants(chosen: Mistake[], all: Mistake[], perQuestion: number): Mistake[] {
  if (perQuestion <= 0) return chosen;
  const index = new SimilarIndex(all);
  const taken = new Set(chosen.map((m) => m.path));
  const result: Mistake[] = [];
  for (const m of chosen) {
    result.push(m);
    const variants = index
      .find(m, all.length)
      .filter((v) => !taken.has(v.path))
      .slice(0, perQuestion);
    for (const v of variants) taken.add(v.path);
    result.push(...variants);
  }
  return result;
}
