import type { Mistake } from './model';
import { isDue } from './review';

/** How auto-pick ranks candidates. Add an entry to support a new strategy; the dialog lists them. */
export interface PickStrategy {
  label: string;
  /** Higher first. */
  score(mistake: Mistake, today: string): number;
}

const daysBetween = (from: string, to: string) =>
  from && to ? (Date.parse(to) - Date.parse(from)) / 86_400_000 : 0;

export const PICK_STRATEGIES = {
  due: {
    label: '到期优先（最久没复习的先出）',
    score: (m, today) => (isDue(m, today) ? 1000 + daysBetween(m.nextReview, today) : 0),
  },
  weak: {
    label: '薄弱优先（错得多、难度高）',
    score: (m) =>
      m.difficulty * 2 + m.reviewCount - m.streak * 3 + (m.status === 'mastered' ? -100 : 0),
  },
  fresh: {
    label: '从未重做优先',
    score: (m) => (m.reviewCount === 0 ? 100 : 0) - m.reviewCount,
  },
  random: {
    label: '随机',
    score: () => 0,
  },
} satisfies Record<string, PickStrategy>;

export type PickStrategyKey = keyof typeof PICK_STRATEGIES;

export interface PickRule {
  subject: string;
  grade: string;
  qtype: string;
  knowledge: string;
  count: number;
  strategy: PickStrategyKey;
  includeMastered: boolean;
}

export const DEFAULT_PICK: PickRule = {
  subject: '',
  grade: '',
  qtype: '',
  knowledge: '',
  count: 10,
  strategy: 'due',
  includeMastered: false,
};

/** Picks up to `rule.count` mistakes; ties break randomly so repeated papers vary. */
export function pickMistakes(
  mistakes: Mistake[],
  rule: PickRule,
  today: string,
  random = Math.random,
): Mistake[] {
  const strategy: PickStrategy = PICK_STRATEGIES[rule.strategy] ?? PICK_STRATEGIES.due;
  return mistakes
    .filter(
      (m) =>
        (!rule.subject || m.subject === rule.subject) &&
        (!rule.grade || m.grade === rule.grade) &&
        (!rule.qtype || m.qtype === rule.qtype) &&
        (!rule.knowledge || m.knowledge.includes(rule.knowledge)) &&
        (rule.includeMastered || m.status !== 'mastered'),
    )
    .map((m) => ({ m, score: strategy.score(m, today), tie: random() }))
    .sort((a, b) => b.score - a.score || a.tie - b.tie)
    .slice(0, Math.max(0, rule.count))
    .map(({ m }) => m);
}
