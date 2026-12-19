import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSource } from './helpers/load.mjs';

const core = loadSource(`
  export * from './src/core/dates';
  export * from './src/core/text';
  export * from './src/core/note';
  export * from './src/core/review';
  export * from './src/core/filter';
  export * from './src/core/paper';
  export * from './src/core/questionTypes';
  export * from './src/core/autoPick';
  export * from './src/core/similar';
  export * from './src/core/grading';
  export { ANSWER_LAYOUTS } from './src/core/answerLayouts';
  export { normalizeSettings } from './src/settings';
`);

const input = {
  subject: '数学',
  grade: '高一',
  chapter: '二次函数',
  qtype: '解答题',
  knowledge: ['顶点式', '最值'],
  source: '期中 第12题',
  reasons: ['计算失误'],
  difficulty: 4,
  question: '求 $y=x^2-2x+3$ 的最小值。\n\n![[q1.png]]',
  wrong: '3',
  answer: '2',
  analysis: '配方得 $(x-1)^2+2$。',
};

const mistake = (over = {}) => ({
  path: '错题库/数学/a.md',
  title: 'a',
  student: '',
  subject: '数学',
  grade: '高一',
  chapter: '',
  qtype: '',
  knowledge: [],
  source: '',
  exam: '',
  reasons: [],
  difficulty: 3,
  status: 'new',
  created: '2026-10-01',
  lastReview: '',
  nextReview: '2026-10-01',
  reviewCount: 0,
  streak: 0,
  history: [],
  ...over,
});

test('a new note round-trips through its sections', () => {
  const note = core.mistakeNote(input, '2026-10-30');
  assert.match(note, /^---\ntype: mistake\nsubject: "数学"/);
  assert.match(note, /knowledge: \["顶点式", "最值"\]/);
  const sections = core.parseSections(note);
  assert.equal(sections.question, input.question);
  assert.equal(sections.answer, '2');
  assert.equal(sections.reflection, '');
});

test('sections parse CRLF, BOM, and ignore headings inside code fences', () => {
  const text =
    '\uFEFF---\r\ntype: mistake\r\n---\r\n## 题目\r\n```\r\n## 正确答案\r\n```\r\n## 正确答案\r\nB\r\n';
  const sections = core.parseSections(text);
  assert.equal(sections.question, '```\n## 正确答案\n```');
  assert.equal(sections.answer, 'B');
});

test('frontmatter becomes a mistake; other notes are ignored', () => {
  assert.equal(core.readMistake('x.md', { type: 'note' }), null);
  const m = core.readMistake('错题库/数学/x.md', {
    type: 'mistake',
    subject: '数学',
    knowledge: '函数，导数',
    reason: ['审题错误'],
    status: 'bogus',
    next_review: '2026-11-01T08:00',
    streak: '2',
  });
  assert.deepEqual(m.knowledge, ['函数', '导数']);
  assert.equal(m.status, 'new');
  assert.equal(m.nextReview, '2026-11-01');
  assert.equal(m.streak, 2);
  assert.equal(m.title, 'x');
});

test('file names are safe on Windows', () => {
  assert.equal(core.safeFileName('a<b>:c"d/e\\f|g?h*i'), 'a b c d e f g h i');
  assert.equal(core.safeFileName('CON'), 'CON_');
  assert.equal(core.safeFileName('题目. . '), '题目');
  assert.equal(core.safeFileName('![[img.png]]'), '错题');
  assert.ok(core.safeFileName('长'.repeat(200)).length <= 60);
});

test('review follows the intervals and masters after the last one', () => {
  let state = { reviewCount: 0, streak: 0 };
  const days = [];
  for (let i = 0; i < 6; i++) {
    state = core.review(state, 'good', '2026-10-30');
    days.push(state.nextReview);
  }
  assert.deepEqual(days, [
    '2026-10-31',
    '2026-11-01',
    '2026-11-03',
    '2026-11-06',
    '2026-11-14',
    '2026-11-29',
  ]);
  const done = core.review(state, 'good', '2026-10-30');
  assert.equal(done.status, 'mastered');
  assert.equal(done.nextReview, '');
  const again = core.review(state, 'again', '2026-12-31');
  assert.deepEqual([again.streak, again.nextReview], [0, '2027-01-01']);
  const hard = core.review({ reviewCount: 3, streak: 5 }, 'hard', '2026-10-30');
  assert.deepEqual([hard.streak, hard.nextReview], [5, '2026-11-07']);
});

test('due excludes mastered and future mistakes', () => {
  assert.equal(core.isDue(mistake({ nextReview: '' }), '2026-10-30'), true);
  assert.equal(core.isDue(mistake({ nextReview: '2026-10-31' }), '2026-10-30'), false);
  assert.equal(core.isDue(mistake({ status: 'mastered', nextReview: '' }), '2026-10-30'), false);
});

test('filters and statistics', () => {
  const list = [
    mistake({ path: '1', reasons: ['粗心大意'], knowledge: ['函数'] }),
    mistake({ path: '2', subject: '物理', reasons: ['粗心大意', '概念不清'], knowledge: ['力'] }),
    mistake({ path: '3', status: 'mastered', knowledge: ['函数'] }),
  ];
  const f = (over) =>
    core.filterMistakes(list, { ...core.EMPTY_FILTER, ...over }, '2026-10-30').map((m) => m.path);
  assert.deepEqual(f({ subject: '物理' }), ['2']);
  assert.deepEqual(f({ knowledge: '函数', dueOnly: true }), ['1']);
  assert.deepEqual(f({ search: '力' }), ['2']);
  const s = core.stats(list, '2026-10-30');
  assert.deepEqual([s.total, s.due, s.mastered], [3, 2, 1]);
  assert.deepEqual(s.reasons[0], ['粗心大意', 2]);
});

const items = [
  {
    mistake: mistake({ path: 'm1', subject: '数学' }),
    sections: { question: 'Q1', answer: 'A1', analysis: 'X1' },
  },
  {
    mistake: mistake({ path: 'p1', subject: '物理' }),
    sections: { question: 'Q2', answer: '', analysis: '' },
  },
  {
    mistake: mistake({ path: 'm2', subject: '数学' }),
    sections: { question: '', answer: 'A3', analysis: '' },
  },
];

test('a paper groups by subject and puts answers at the end', () => {
  const paper = core.buildPaper(items, core.DEFAULT_PAPER, '2026-10-30');
  assert.match(paper, /^---\ntype: mneme-paper\n[\s\S]*?\n---\n\n# 错题重练\n/);
  assert.match(paper, /姓名：/);
  assert.ok(paper.indexOf('## 一、数学') < paper.indexOf('## 二、物理'));
  // Numbering follows the grouped order: both math questions come first.
  assert.match(paper, /\*\*2\.\*\* !\[\[m2#题目\]\]/);
  assert.match(
    paper,
    /mneme-page-break[\s\S]*## 参考答案[\s\S]*\*\*1\.\*\* A1\n\n\*\*解析：\*\* X1/,
  );
  assert.match(paper, /\*\*3\.\*\* （未填写答案）/);
  assert.match(paper, /mneme-space/);
});

test('every answer layout produces a paper', () => {
  for (const answers of Object.keys(core.ANSWER_LAYOUTS)) {
    const paper = core.buildPaper(
      items,
      { ...core.DEFAULT_PAPER, answers, spaceByType: false, answerSpace: 0 },
      '2026-10-30',
    );
    assert.equal(paper.includes('## 参考答案'), answers === 'end', answers);
    assert.equal(paper.includes('> [!note]- 答案'), answers === 'inline', answers);
    assert.equal(paper.includes('mneme-space'), false);
  }
});

test('shuffle is repeatable with a seeded random source', () => {
  const options = {
    ...core.DEFAULT_PAPER,
    shuffle: true,
    groupBySubject: false,
    groupByType: false,
  };
  const order = () =>
    core.orderItems(items, options, () => 0)[0].types[0].items.map((i) => i.mistake.path);
  assert.deepEqual(order(), ['p1', 'm2', 'm1']);
});

test('settings fall back to defaults and normalise Windows folder paths', () => {
  const s = core.normalizeSettings({
    folder: '\\学习\\错题\\',
    intervals: [0, 'x'],
    paper: { title: '周测' },
  });
  assert.equal(s.folder, '学习/错题');
  assert.deepEqual(s.intervals, [1, 2, 4, 7, 15, 30]);
  assert.equal(s.paper.title, '周测');
  assert.equal(s.paper.answers, 'end');
});

test('question type is stored and read back', () => {
  assert.match(core.mistakeNote(input, '2026-10-30'), /qtype: "解答题"/);
  assert.equal(core.readMistake('a.md', { type: 'mistake', qtype: '填空题' }).qtype, '填空题');
  assert.equal(core.questionType('').label, '其他');
  assert.equal(core.questionType('口算题').label, '口算题');
});

test('a paper groups by type in exam order, with type spacing and choice brackets', () => {
  const typed = ['解答题', '单选题', '填空题'].map((qtype, i) => ({
    mistake: mistake({ path: String(i), qtype }),
    sections: { question: `Q-${qtype}`, answer: '', analysis: '' },
  }));
  const paper = core.buildPaper(typed, core.DEFAULT_PAPER, '2026-10-30');
  const at = (text) => paper.indexOf(text);
  assert.ok(at('## 一、数学') < at('### （一）单选题'));
  assert.ok(at('### （一）单选题') < at('### （二）填空题'));
  assert.ok(at('### （二）填空题') < at('### （三）解答题'));
  // Numbered in printed order; a choice gets its bracket and no working space.
  assert.match(
    paper,
    /\*\*1\.\*\* Q-单选题\n\n<div class="mneme-mark">（　　）<\/div>\n\n(<div class="mneme-question-start">|##)/,
  );
  // A full answer leaves eight lines.
  assert.match(paper, /Q-解答题\n\n<div class="mneme-space" style="height: 12\.8em">/);
  // Without subjects, types become the top level.
  const flat = core.buildPaper(
    typed,
    { ...core.DEFAULT_PAPER, groupBySubject: false },
    '2026-10-30',
  );
  assert.match(flat, /## 一、单选题[^]*## 二、填空题[^]*## 三、解答题/);
});

test('the number joins the question unless the question opens with a block', () => {
  const one = (question) =>
    core.buildPaper(
      [{ mistake: mistake({ path: 'q' }), sections: { question, answer: '', analysis: '' } }],
      { ...core.DEFAULT_PAPER, groupBySubject: false, groupByType: false, answers: 'none' },
      '2026-10-30',
    );
  assert.match(one('求最小值。'), /\*\*1\.\*\* 求最小值。/);
  assert.match(one('$$x^2$$'), /\*\*1\.\*\*\n\n\$\$x\^2\$\$/);
  assert.match(one('- A\n- B'), /\*\*1\.\*\*\n\n- A/);
  assert.match(one('| a | b |'), /\*\*1\.\*\*\n\n\| a/);
  assert.match(one('求最小值。'), /<span>姓名：________<\/span><span>班级/);
});
