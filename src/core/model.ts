import type { HistoryEntry } from './history';

/** One mistake note, read from its frontmatter. The body stays in the note and is read on demand. */
export interface Mistake {
  path: string;
  title: string;
  /** Whose mistake it is; '' when the book has no students set up. */
  student: string;
  subject: string;
  grade: string;
  chapter: string;
  /** Question type such as 单选题; see questionTypes.ts. */
  qtype: string;
  knowledge: string[];
  source: string;
  /** Name of the exam note it came from, or ''; see exam.ts. */
  exam: string;
  reasons: string[];
  difficulty: number;
  status: MistakeStatus;
  created: string;
  lastReview: string;
  nextReview: string;
  reviewCount: number;
  /** Correct reviews in a row; drives the interval of the next review. */
  streak: number;
  /** Past reviews, oldest first; see history.ts. */
  history: HistoryEntry[];
  /** Made by 生成示例数据. */
  sample: boolean;
}

export type MistakeStatus = 'new' | 'reviewing' | 'mastered';

export const STATUS_LABELS: Record<MistakeStatus, string> = {
  new: '未复习',
  reviewing: '复习中',
  mastered: '已掌握',
};

export const DEFAULT_SUBJECTS = [
  '语文',
  '数学',
  '英语',
  '物理',
  '化学',
  '生物',
  '历史',
  '地理',
  '道法',
];

export const DEFAULT_GRADES = ['初一', '初二', '初三', '高一', '高二', '高三'];

/** Common causes from paper mistake books: telling them apart is what makes the book useful. */
export const DEFAULT_REASONS = [
  '概念不清',
  '审题错误',
  '计算失误',
  '方法不会',
  '粗心大意',
  '知识遗漏',
  '时间不够',
];

/** The headings of a mistake note, in order. */
export const SECTIONS = {
  question: '题目',
  wrong: '我的错解',
  answer: '正确答案',
  analysis: '解析',
  reflection: '反思',
} as const;

export type SectionKey = keyof typeof SECTIONS;
