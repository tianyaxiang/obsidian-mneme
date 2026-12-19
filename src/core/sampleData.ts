import type { NewExam } from './exam';
import type { HistoryEntry } from './history';
import type { NewMistake } from './note';
import type { ReviewGrade } from './review';

/** Marks notes made by "生成示例数据", so they can be removed again without touching real ones. */
export const SAMPLE_KEY = 'sample';

export interface SampleMistake {
  input: Omit<NewMistake, 'student'>;
  /** Reviews `daysAgo` days before today, oldest first. */
  reviews: { daysAgo: number; grade: ReviewGrade }[];
  mastered?: boolean;
  /** Linked to the sample exam. */
  inExam?: boolean;
}

const blank = { wrong: '', analysis: '' };

/** A small, varied book: three subjects, several types, shared knowledge points, a few weeks of reviews. */
export const SAMPLE_MISTAKES: SampleMistake[] = [
  {
    input: {
      ...blank,
      subject: '数学',
      grade: '高一',
      chapter: '二次函数',
      qtype: '解答题',
      knowledge: ['二次函数', '最值'],
      source: '示例 · 期中考试 第 18 题',
      reasons: ['计算失误'],
      difficulty: 3,
      question: '求函数 $y = x^2 - 2x + 3$ 在区间 $[0, 3]$ 上的最小值和最大值。',
      wrong: '只算了顶点，得最小值 2，漏了端点，最大值写成 3。',
      answer: '最小值 2（$x = 1$），最大值 6（$x = 3$）。',
      analysis: '配方得 $y = (x-1)^2 + 2$。闭区间上的最值要同时比较顶点和两个端点。',
    },
    reviews: [
      { daysAgo: 20, grade: 'again' },
      { daysAgo: 12, grade: 'hard' },
      { daysAgo: 5, grade: 'good' },
    ],
    inExam: true,
  },
  {
    input: {
      ...blank,
      subject: '数学',
      grade: '高一',
      chapter: '二次函数',
      qtype: '单选题',
      knowledge: ['二次函数', '单调性'],
      source: '示例 · 期中考试 第 6 题',
      reasons: ['概念不清'],
      difficulty: 2,
      question:
        '函数 $f(x) = -x^2 + 4x$ 的单调递增区间是\n\nA. $(-\\infty, 2]$　B. $[2, +\\infty)$　C. $(-\\infty, 4]$　D. $[0, 4]$',
      wrong: 'B',
      answer: 'A',
      analysis: '开口向下，对称轴 $x = 2$，对称轴左侧递增。',
    },
    reviews: [
      { daysAgo: 18, grade: 'good' },
      { daysAgo: 15, grade: 'good' },
      { daysAgo: 9, grade: 'good' },
    ],
    inExam: true,
  },
  {
    input: {
      ...blank,
      subject: '数学',
      grade: '高一',
      chapter: '集合',
      qtype: '填空题',
      knowledge: ['集合', '交集'],
      source: '示例 · 周测',
      reasons: ['审题错误'],
      difficulty: 2,
      question:
        '已知 $A = \\{x \\mid x > 1\\}$，$B = \\{x \\mid x \\le 3\\}$，则 $A \\cap B =$ ______。',
      wrong: '$[1, 3]$',
      answer: '$(1, 3]$',
      analysis: '注意 $x > 1$ 不含 1，端点开闭要看清。',
    },
    reviews: [
      { daysAgo: 25, grade: 'good' },
      { daysAgo: 23, grade: 'good' },
      { daysAgo: 19, grade: 'good' },
      { daysAgo: 12, grade: 'good' },
    ],
    mastered: true,
  },
  {
    input: {
      ...blank,
      subject: '数学',
      grade: '高一',
      chapter: '二次函数',
      qtype: '解答题',
      knowledge: ['二次函数', '最值', '分类讨论'],
      source: '示例 · 期中考试 第 21 题',
      reasons: ['方法不会'],
      difficulty: 5,
      question: '已知 $f(x) = x^2 - 2ax + 1$，求 $f(x)$ 在 $[0, 2]$ 上的最小值 $g(a)$。',
      answer:
        '$a \\le 0$ 时 $g(a) = 1$；$0 < a < 2$ 时 $g(a) = 1 - a^2$；$a \\ge 2$ 时 $g(a) = 5 - 4a$。',
      analysis: '对称轴 $x = a$ 与区间的位置关系分三种情况讨论。',
    },
    reviews: [
      { daysAgo: 10, grade: 'again' },
      { daysAgo: 3, grade: 'again' },
    ],
    inExam: true,
  },
  {
    input: {
      ...blank,
      subject: '物理',
      grade: '高一',
      chapter: '牛顿运动定律',
      qtype: '计算题',
      knowledge: ['受力分析', '牛顿第二定律'],
      source: '示例 · 单元测试',
      reasons: ['概念不清', '知识遗漏'],
      difficulty: 4,
      question:
        '质量为 2 kg 的物体放在倾角 30° 的斜面上，动摩擦因数 0.2，求物体下滑的加速度（$g$ 取 10 m/s²）。',
      wrong: '漏掉摩擦力，算成 5 m/s²。',
      answer: '约 3.27 m/s²',
      analysis:
        '$a = g\\sin 30° - \\mu g\\cos 30° = 5 - 0.2 \\times 10 \\times 0.866 \\approx 3.27$ m/s²。',
    },
    reviews: [
      { daysAgo: 14, grade: 'hard' },
      { daysAgo: 6, grade: 'good' },
    ],
  },
  {
    input: {
      ...blank,
      subject: '物理',
      grade: '高一',
      chapter: '牛顿运动定律',
      qtype: '多选题',
      knowledge: ['受力分析'],
      source: '示例 · 作业',
      reasons: ['粗心大意'],
      difficulty: 3,
      question:
        '静止在水平桌面上的书，下列说法正确的是\n\nA. 书受重力和支持力　B. 支持力与重力是一对平衡力\nC. 书对桌面的压力就是重力　D. 压力与支持力是一对相互作用力',
      wrong: 'ABC',
      answer: 'ABD',
      analysis: '压力和重力性质不同、受力物体不同，不能说压力就是重力。',
    },
    reviews: [],
  },
  {
    input: {
      ...blank,
      subject: '英语',
      grade: '高一',
      chapter: 'Unit 3',
      qtype: '单选题',
      knowledge: ['定语从句'],
      source: '示例 · 周测',
      reasons: ['知识遗漏'],
      difficulty: 2,
      question:
        'This is the school ______ my father studied ten years ago.\n\nA. that　B. which　C. where　D. when',
      wrong: 'A',
      answer: 'C',
      analysis: '先行词 school 在从句中作地点状语，用关系副词 where。',
    },
    reviews: [
      { daysAgo: 8, grade: 'again' },
      { daysAgo: 1, grade: 'hard' },
    ],
  },
  {
    input: {
      ...blank,
      subject: '英语',
      grade: '高一',
      chapter: 'Unit 3',
      qtype: '完形填空',
      knowledge: ['定语从句', '词义辨析'],
      source: '示例 · 月考',
      reasons: ['审题错误'],
      difficulty: 3,
      question:
        '…he finally found the book ______ he had been looking for.\n\nA. what　B. that　C. where　D. who',
      wrong: 'A',
      answer: 'B',
      analysis: '先行词 the book 在从句中作宾语，用 that / which；what 不能引导定语从句。',
    },
    reviews: [{ daysAgo: 4, grade: 'good' }],
  },
];

export const SAMPLE_EXAM: Omit<NewExam, 'student' | 'date'> & { daysAgo: number } = {
  name: '示例 · 期中考试 数学',
  subject: '数学',
  score: 104,
  fullScore: 150,
  daysAgo: 21,
};

/** Review history and state as the frontmatter of a note reviewed as `sample.reviews` says. */
export function sampleReviewState(
  sample: SampleMistake,
  dayBefore: (days: number) => string,
): Record<string, unknown> {
  const history: HistoryEntry[] = sample.reviews.map((r) => ({
    day: dayBefore(r.daysAgo),
    grade: r.grade,
  }));
  let streak = 0;
  for (const r of history)
    streak = r.grade === 'good' ? streak + 1 : r.grade === 'again' ? 0 : streak;
  const last = history[history.length - 1];
  return {
    history: history.map((e) => `${e.day}:${e.grade}`),
    review_count: history.length,
    streak,
    last_review: last?.day ?? '',
    status: sample.mastered ? 'mastered' : history.length ? 'reviewing' : 'new',
    // Due today, so the review page has something to show at once.
    next_review: sample.mastered ? '' : dayBefore(0),
    [SAMPLE_KEY]: true,
  };
}
