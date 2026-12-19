import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSource } from './helpers/load.mjs';

const core = loadSource(`
  export * from './src/core/autoPick';
  export * from './src/core/filter';
  export * from './src/core/grading';
  export * from './src/core/paper';
  export * from './src/core/similar';
`);

const mistake = (over = {}) => ({
  path: 'a.md',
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

const item = (path, question = `Q-${path}`) => ({
  mistake: mistake({ path, title: path }),
  sections: { question, answer: '', analysis: '' },
});

test('auto-pick filters, ranks by strategy, and caps the count', () => {
  const list = [
    mistake({ path: 'a', nextReview: '2026-10-01' }),
    mistake({ path: 'b', nextReview: '2026-10-29' }),
    mistake({ path: 'c', nextReview: '2026-11-30', reviewCount: 2 }),
    mistake({ path: 'd', status: 'mastered', nextReview: '' }),
    mistake({ path: 'e', subject: '物理' }),
  ];
  const pick = (over) =>
    core
      .pickMistakes(
        list,
        { ...core.DEFAULT_PICK, subject: '数学', ...over },
        '2026-10-30',
        () => 0.5,
      )
      .map((m) => m.path);
  assert.deepEqual(pick({ count: 2 }), ['a', 'b']);
  assert.ok(!pick({ count: 10 }).includes('d'));
  assert.ok(pick({ count: 10, includeMastered: true }).includes('d'));
  assert.equal(pick({ strategy: 'fresh', count: 3 }).at(-1), 'c');
});

test('similar mistakes share knowledge or chapter within a subject', () => {
  const a = mistake({
    path: 'a',
    knowledge: ['函数', '最值'],
    chapter: '二次函数',
    qtype: '解答题',
  });
  const list = [
    a,
    mistake({ path: 'b', knowledge: ['函数', '最值'] }),
    mistake({ path: 'c', knowledge: ['函数'] }),
    mistake({ path: 'd', chapter: '二次函数' }),
    mistake({ path: 'e', qtype: '解答题' }),
    mistake({ path: 'f', subject: '物理', knowledge: ['函数'] }),
  ];
  assert.deepEqual(
    core.similarMistakes(a, list).map((m) => m.path),
    ['b', 'c', 'd'],
  );
  // Variants follow their question and are never repeated: b is chosen itself, so a gets c.
  assert.deepEqual(
    core.withVariants([a, list[1]], list, 1).map((m) => m.path),
    ['a', 'c', 'b'],
  );
  assert.deepEqual(
    core.withVariants([a], list, 0).map((m) => m.path),
    ['a'],
  );
});

test('a paper carries a grading checklist that parses back, and prints without it', () => {
  const options = { ...core.DEFAULT_PAPER, groupByType: false };
  const paper = core.buildPaper([item('m1'), item('m2')], options, '2026-10-30');
  assert.match(paper, /^---\ntype: mneme-paper\n/);
  assert.deepEqual(
    core.parseGrading(paper).map((l) => [l.path, l.correct]),
    [
      ['m1', false],
      ['m2', false],
    ],
  );
  const graded = paper.replace('- [ ] 1.', '- [x] 1.').replace(/\n/g, '\r\n');
  assert.deepEqual(
    core.parseGrading(graded).map((l) => l.correct),
    [true, false],
  );
  const printable = core.printablePaper(paper);
  assert.doesNotMatch(printable, /批改|type: mneme-paper/);
  assert.match(printable, /^# 错题重练/);
  assert.equal(printable.match(/mneme-question-start/g).length, 2);
});

test('correction boxes are optional', () => {
  const items = [item('m1'), item('m2')];
  const on = core.buildPaper(items, { ...core.DEFAULT_PAPER, correctionBox: true }, '2026-10-30');
  assert.equal(on.match(/mneme-correction/g).length, 2);
  assert.doesNotMatch(core.buildPaper(items, core.DEFAULT_PAPER, '2026-10-30'), /mneme-correction/);
});

test('mastery per knowledge point lists the weakest first', () => {
  const s = core.stats(
    [
      mistake({ knowledge: ['函数'], status: 'mastered' }),
      mistake({ knowledge: ['函数', '导数'] }),
      mistake({ knowledge: ['导数'] }),
    ],
    '2026-10-30',
  );
  assert.deepEqual(s.knowledge, [
    { name: '导数', total: 2, mastered: 0 },
    { name: '函数', total: 2, mastered: 1 },
  ]);
});

const session = loadSource(`export * from './src/core/reviewSession';`);

test('a review session requeues 还是不会 once and records each card once', () => {
  const s = new session.ReviewSession([mistake({ path: 'a' }), mistake({ path: 'b' })]);
  assert.equal(s.answer('again', 10), true);
  assert.equal(s.answer('good', 5), true);
  assert.deepEqual(s.progress, { done: 2, total: 3 });
  assert.equal(s.current.mistake.path, 'a');
  assert.equal(s.current.practice, true);
  // The relearning answer is not saved, and a second 还是不会 does not requeue again.
  assert.equal(s.answer('again', 3), false);
  assert.equal(s.finished, true);
  const sum = s.summary();
  assert.deepEqual(
    [sum.answered, sum.good, sum.again, sum.accuracy, sum.seconds],
    [2, 1, 1, 50, 15],
  );
  assert.deepEqual(
    sum.weak.map((m) => m.path),
    ['a'],
  );
});

test('a practice-only session saves nothing but still summarises', () => {
  const s = new session.ReviewSession([mistake({ path: 'a' })], true);
  assert.equal(s.answer('hard', 4), false);
  assert.equal(s.results.length, 0);
  assert.deepEqual([s.summary().answered, s.summary().hard], [1, 1]);
});

test('skipping moves on without a result', () => {
  const s = new session.ReviewSession([mistake({ path: 'a' }), mistake({ path: 'b' })]);
  s.skip();
  assert.equal(s.current.mistake.path, 'b');
  assert.equal(s.summary().skipped, 1);
});

test('grade buttons show when the question comes back', () => {
  const m = { reviewCount: 0, streak: 0 };
  assert.equal(session.nextReviewLabel(m, 'again', '2026-10-30'), '明天');
  assert.equal(
    session.nextReviewLabel({ reviewCount: 2, streak: 2 }, 'good', '2026-10-30'),
    '4 天后',
  );
  assert.equal(
    session.nextReviewLabel({ reviewCount: 6, streak: 6 }, 'good', '2026-10-30'),
    '已掌握',
  );
  assert.equal(session.formatDuration(75), '1 分 15 秒');
  assert.equal(session.formatDuration(9.4), '9 秒');
});

const edit = loadSource(`
  export * from './src/core/metadata';
  export * from './src/core/batchActions';
  export { sortMistakes } from './src/core/filter';
`);

test('editing writes every field; batch patches only set ones and add to lists', () => {
  const fm = { type: 'mistake', knowledge: ['函数'], reason: '粗心大意', difficulty: 2 };
  edit.applyPatch(fm, {
    subject: '',
    chapter: '导数',
    knowledge: ['函数', '最值'],
    reasons: ['审题错误'],
    difficulty: 0,
  });
  assert.deepEqual(fm, {
    type: 'mistake',
    knowledge: ['函数', '最值'],
    reason: ['粗心大意', '审题错误'],
    difficulty: 2,
    chapter: '导数',
  });
  const full = {};
  edit.writeMeta(full, {
    subject: '物理',
    grade: '初二',
    qtype: '计算题',
    chapter: '',
    knowledge: [],
    source: '',
    reasons: ['概念不清'],
    difficulty: 9,
  });
  assert.equal(full.reason[0], '概念不清');
  assert.equal(full.difficulty, 5);
  assert.equal(full.chapter, '');
});

test('batch actions set review state', () => {
  const fm = { status: 'reviewing', next_review: '2026-11-01', streak: 3 };
  edit.BATCH_ACTIONS.reset.apply(fm, '2026-10-30');
  assert.deepEqual(fm, { status: 'new', next_review: '2026-10-30', streak: 0 });
  edit.BATCH_ACTIONS.mastered.apply(fm, '2026-10-30');
  assert.deepEqual([fm.status, fm.next_review], ['mastered', '']);
  edit.BATCH_ACTIONS.dueToday.apply(fm, '2026-10-31');
  assert.deepEqual([fm.status, fm.next_review], ['reviewing', '2026-10-31']);
});

test('library sorts', () => {
  const list = [
    mistake({ path: 'a', title: 'a', created: '2026-10-01', nextReview: '', difficulty: 2 }),
    mistake({
      path: 'b',
      title: 'b',
      created: '2026-10-03',
      nextReview: '2026-11-02',
      reviewCount: 5,
      streak: 1,
    }),
    mistake({
      path: 'c',
      title: 'c',
      created: '2026-10-02',
      nextReview: '2026-10-30',
      difficulty: 5,
    }),
  ];
  const order = (key) => edit.sortMistakes(list, key).map((m) => m.path);
  assert.deepEqual(order('newest'), ['b', 'c', 'a']);
  assert.deepEqual(order('due'), ['c', 'b', 'a']);
  assert.deepEqual(order('struggle'), ['b', 'a', 'c']);
  assert.deepEqual(order('difficulty'), ['c', 'b', 'a']);
});

const reportLib = loadSource(`
  export * from './src/core/history';
  export * from './src/core/report';
`);

test('review history parses, appends and caps', () => {
  assert.deepEqual(reportLib.parseHistory(['2026-10-01:good', 'junk', '2026-10-02:meh', 3]), [
    { day: '2026-10-01', grade: 'good' },
  ]);
  const long = Array.from(
    { length: 60 },
    (_, i) => `2026-01-${String((i % 28) + 1).padStart(2, '0')}:again`,
  );
  const next = reportLib.appendHistory(long, { day: '2026-10-30', grade: 'good' });
  assert.equal(next.length, reportLib.HISTORY_LIMIT);
  assert.equal(next.at(-1), '2026-10-30:good');
  assert.deepEqual(reportLib.appendHistory(undefined, { day: '2026-10-30', grade: 'hard' }), [
    '2026-10-30:hard',
  ]);
});

test('weeks start on Monday', () => {
  assert.equal(reportLib.weekStart('2026-10-30'), '2026-10-26'); // Friday
  assert.equal(reportLib.weekStart('2026-10-26'), '2026-10-26'); // Monday
  assert.equal(reportLib.weekStart('2026-11-01'), '2026-10-26'); // Sunday
});

test('a report counts additions and reviews by week and subject', () => {
  const list = [
    mistake({
      path: 'a',
      title: 'a',
      created: '2026-10-27',
      reasons: ['粗心大意'],
      history: [
        { day: '2026-10-20', grade: 'again' },
        { day: '2026-10-28', grade: 'again' },
        { day: '2026-10-29', grade: 'good' },
        { day: '2026-01-01', grade: 'good' },
      ],
    }),
    mistake({
      path: 'b',
      title: 'b',
      subject: '物理',
      created: '2026-10-21',
      status: 'mastered',
      lastReview: '2026-10-29',
      history: [{ day: '2026-10-22', grade: 'good' }],
    }),
  ];
  const r = reportLib.buildReport(list, '2026-10-30', 2);
  assert.equal(r.from, '2026-10-19');
  assert.deepEqual(
    r.weeks.map((w) => [w.start, w.added, w.reviews, w.accuracy]),
    [
      ['2026-10-19', 1, 2, 50],
      ['2026-10-26', 1, 2, 50],
    ],
  );
  assert.deepEqual([r.added, r.reviews, r.accuracy, r.masteredInPeriod], [2, 4, 50, 1]);
  assert.deepEqual(r.reasons, [['粗心大意', 1]]);
  assert.deepEqual(
    r.struggles.map((s) => [s.mistake.path, s.again]),
    [['a', 2]],
  );
  assert.deepEqual(
    r.subjects.map((s) => [s.subject, s.total, s.mastered, s.reviews, s.accuracy]),
    [
      ['数学', 1, 0, 3, 33],
      ['物理', 1, 1, 1, 100],
    ],
  );
  const note = reportLib.reportNote(r, '学情报告');
  assert.match(note, /\| 2 \| 4 \| 50% \| 1 \|/);
  assert.match(note, /\[\[a\\\|a\]\]/);
});

const students = loadSource(`
  export * from './src/core/students';
  export { mistakeNote, readMistake } from './src/core/note';
  export { buildPaper, DEFAULT_PAPER } from './src/core/paper';
  export { writeMeta } from './src/core/metadata';
  export { normalizeSettings } from './src/settings';
`);

test('students scope the book; unassigned notes show for everyone', () => {
  const scope = { students: ['小明', '小红'], current: '小明' };
  assert.equal(students.inScope({ student: '小明' }, scope), true);
  assert.equal(students.inScope({ student: '小红' }, scope), false);
  assert.equal(students.inScope({ student: '' }, scope), true);
  assert.equal(students.inScope({ student: '小红' }, { students: [], current: '' }), true);
  assert.equal(students.currentStudent(['小明', '小红'], '小刚'), '小明');
  assert.equal(students.currentStudent([], '小明'), '');
  const s = students.normalizeSettings({
    students: [' 小明 ', '小明', '', 3],
    currentStudent: '小红',
  });
  assert.deepEqual([s.students, s.currentStudent], [['小明'], '小明']);
});

test('the student is written only when set, and read back', () => {
  const base = {
    subject: '数学',
    grade: '',
    chapter: '',
    qtype: '',
    knowledge: [],
    source: '',
    reasons: [],
    difficulty: 3,
    question: 'Q',
    wrong: '',
    answer: '',
    analysis: '',
  };
  assert.doesNotMatch(students.mistakeNote(base, '2026-10-30'), /student/);
  const note = students.mistakeNote({ ...base, student: '小明' }, '2026-10-30');
  assert.match(note, /student: "小明"/);
  assert.equal(students.readMistake('a.md', { type: 'mistake', student: '小明' }).student, '小明');
  const fm = { student: '小明' };
  students.writeMeta(fm, { ...base, student: '' });
  assert.equal('student' in fm, false);
});

test('papers fill in the student name, and the notebook layout shows the lesson', () => {
  const item = {
    mistake: mistake({ path: 'm', reasons: ['计算失误'] }),
    sections: { question: 'Q', wrong: 'W', answer: 'A', analysis: 'X', reflection: 'R' },
  };
  const paper = students.buildPaper(
    [item],
    { ...students.DEFAULT_PAPER, studentName: '小明', answers: 'notebook' },
    '2026-10-30',
  );
  assert.match(paper, /姓名：小明/);
  assert.match(
    paper,
    /我的错解（计算失误）<\/div>\n\nW\n\n[^]*正确答案<\/div>\n\nA[^]*解析<\/div>\n\nX[^]*反思<\/div>\n\nR/,
  );
  assert.doesNotMatch(paper, /参考答案/);
});

const indexLib = loadSource(`
  export { MistakeIndex } from './src/core/noteIndex';
  export { filterMistakes, EMPTY_FILTER, sortMistakes, stats } from './src/core/filter';
  export { similarMistakes } from './src/core/similar';
`);

function fakeVault(notes) {
  let reads = 0;
  return {
    notes,
    get reads() {
      return reads;
    },
    paths: () => Object.keys(notes),
    frontmatter: (path) => {
      reads++;
      return notes[path];
    },
  };
}

test('the index reads once and then follows single notes', () => {
  const vault = fakeVault({
    'a.md': { type: 'mistake', subject: '数学' },
    'b.md': { type: 'note' },
    'c.png': undefined,
  });
  const index = new indexLib.MistakeIndex(vault);
  assert.deepEqual(
    index.all().map((m) => m.path),
    ['a.md'],
  );
  const reads = vault.reads;
  index.all();
  assert.equal(vault.reads, reads, 'a second read uses the index');

  vault.notes['b.md'] = { type: 'mistake', subject: '物理' };
  index.update('b.md');
  assert.deepEqual(
    index
      .all()
      .map((m) => m.path)
      .sort(),
    ['a.md', 'b.md'],
  );
  vault.notes['a.md'] = { type: 'note' };
  index.update('a.md');
  assert.deepEqual(
    index.all().map((m) => m.path),
    ['b.md'],
  );
  vault.notes['d.md'] = vault.notes['b.md'];
  index.rename('b.md', 'd.md');
  assert.deepEqual(
    index.all().map((m) => m.path),
    ['d.md'],
  );
  index.remove('d.md');
  assert.deepEqual(index.all(), []);
  // Non-notes are ignored, and a change before the first read reads nothing.
  index.update('c.png');
  const fresh = new indexLib.MistakeIndex(fakeVault({ 'x.md': { type: 'mistake' } }));
  fresh.update('x.md');
  assert.equal(fresh.all().length, 1);
});

test('5000 mistakes: the library computes in well under a frame budget per action', () => {
  const subjects = ['数学', '物理', '化学', '英语'];
  const notes = {};
  for (let i = 0; i < 5000; i++) {
    notes[`错题库/${i}.md`] = {
      type: 'mistake',
      subject: subjects[i % 4],
      knowledge: [`知识点${i % 60}`, `知识点${(i * 7) % 60}`],
      chapter: `第${i % 20}章`,
      reason: ['计算失误'],
      created: `2026-${String((i % 9) + 1).padStart(2, '0')}-01`,
      next_review: '2026-10-30',
      history: ['2026-10-20:good', '2026-10-27:again'],
    };
  }
  const index = new indexLib.MistakeIndex(fakeVault(notes));
  const all = index.all();
  const started = performance.now();
  for (let round = 0; round < 10; round++) {
    const list = indexLib.sortMistakes(
      indexLib.filterMistakes(
        index.all(),
        { ...indexLib.EMPTY_FILTER, subject: '数学' },
        '2026-10-30',
      ),
      'due',
    );
    indexLib.stats(index.all(), '2026-10-30');
    // The library draws 50 rows, each with its similar-question count.
    for (const m of list.slice(0, 50)) indexLib.similarMistakes(m, all);
  }
  const perRefresh = (performance.now() - started) / 10;
  assert.equal(all.length, 5000);
  assert.ok(perRefresh < 250, `one library refresh took ${perRefresh.toFixed(1)} ms`);
});

const examLib = loadSource(`
  export * from './src/core/exam';
  export { mistakeNote, readMistake } from './src/core/note';
  export { filterMistakes, EMPTY_FILTER } from './src/core/filter';
`);

test('exams round-trip and mistakes link to them by wikilink', () => {
  const note = examLib.examNote({
    name: '期中 数学',
    student: '',
    subject: '数学',
    date: '2026-10-28',
    score: 96,
    fullScore: 120,
  });
  assert.match(note, /type: mneme-exam/);
  assert.match(note, /```mneme\n```/);
  assert.doesNotMatch(note, /student/);
  const exam = examLib.readExam('错题库/考试/期中 数学.md', {
    type: 'mneme-exam',
    subject: '数学',
    date: '2026-10-28',
    score: 96,
    full_score: '120',
  });
  assert.deepEqual(
    [exam.name, exam.score, exam.fullScore, examLib.scorePercent(exam)],
    ['期中 数学', 96, 120, 80],
  );
  assert.equal(examLib.readExam('x.md', { type: 'mistake' }), null);
  assert.equal(examLib.readExam('x.md', { type: 'mneme-exam', score: '' }).score, null);

  const mistakeMd = examLib.mistakeNote(
    {
      student: '',
      subject: '数学',
      grade: '',
      chapter: '',
      qtype: '',
      knowledge: [],
      source: '',
      reasons: [],
      difficulty: 3,
      question: 'Q',
      wrong: '',
      answer: '',
      analysis: '',
      exam: '期中 数学',
    },
    '2026-10-30',
  );
  assert.match(mistakeMd, /exam: "\[\[期中 数学\]\]"/);
  for (const value of [
    '[[期中 数学]]',
    '[[错题库/考试/期中 数学|期中]]',
    '期中 数学',
    '[[期中 数学.md#失分分析]]',
  ]) {
    assert.equal(examLib.examNameOf(value), '期中 数学', value);
  }
  const linked = examLib.readMistake('m.md', { type: 'mistake', exam: '[[期中 数学]]' });
  const other = examLib.readMistake('n.md', { type: 'mistake' });
  assert.deepEqual(
    examLib.examMistakes(exam, [linked, other]).map((m) => m.path),
    ['m.md'],
  );
  assert.deepEqual(
    examLib
      .filterMistakes([linked, other], { ...examLib.EMPTY_FILTER, exam: '期中 数学' }, '2026-10-30')
      .map((m) => m.path),
    ['m.md'],
  );
});

test('score trends group scored exams by subject in date order', () => {
  const e = (name, subject, date, score) => ({
    path: name,
    name,
    student: '',
    subject,
    date,
    score,
    fullScore: 100,
  });
  const trends = examLib.scoreTrends([
    e('b', '数学', '2026-10-20', 80),
    e('a', '数学', '2026-09-20', 70),
    e('c', '物理', '2026-10-01', null),
    e('d', '英语', '', 90),
  ]);
  assert.deepEqual(
    trends.map((t) => [t.subject, t.exams.map((x) => x.name)]),
    [['数学', ['a', 'b']]],
  );
});

const sampleLib = loadSource(`
  export * from './src/core/sampleData';
  export { mistakeNote, readMistake } from './src/core/note';
  export { similarMistakes } from './src/core/similar';
`);

test('sample data is varied, links some questions to the exam, and its review state is consistent', () => {
  const samples = sampleLib.SAMPLE_MISTAKES;
  assert.ok(new Set(samples.map((s) => s.input.subject)).size >= 3);
  assert.ok(new Set(samples.map((s) => s.input.qtype)).size >= 5);
  assert.ok(samples.filter((s) => s.inExam).length >= 2);
  const before = (days) => `2026-10-${String(30 - days).padStart(2, '0')}`;
  const state = sampleLib.sampleReviewState(samples[0], before);
  assert.deepEqual(state.history, ['2026-10-10:again', '2026-10-18:hard', '2026-10-25:good']);
  assert.deepEqual(
    [state.streak, state.review_count, state.status, state.next_review, state.sample],
    [1, 3, 'reviewing', '2026-10-30', true],
  );
  const mastered = sampleLib.sampleReviewState(
    samples.find((s) => s.mastered),
    before,
  );
  assert.deepEqual([mastered.status, mastered.next_review], ['mastered', '']);
  // Every sample makes a valid note, and 举一反三 finds similar questions among them.
  const read = samples.map((s, i) =>
    sampleLib.readMistake(`s${i}.md`, { type: 'mistake', ...s.input, reason: s.input.reasons }),
  );
  assert.ok(read.every(Boolean));
  assert.ok(sampleLib.similarMistakes(read[0], read).length >= 2);
});

const review2 = loadSource(`
  export { parseSections } from './src/core/note';
  export { buildPaper, DEFAULT_PAPER } from './src/core/paper';
  export { applyPatch } from './src/core/metadata';
`);

test('code fences of either kind and any length hide headings until properly closed', () => {
  const text = (...lines) => lines.join('\n');
  // A ``` line inside a ~~~ fence does not close it.
  let s = review2.parseSections(text('## 题目', '~~~', '```', '~~~', '## 正确答案', 'real'));
  assert.equal(s.answer, 'real');
  assert.equal(s.question, '~~~\n```\n~~~');
  // A longer fence needs a closing fence at least as long.
  s = review2.parseSections(
    text('## 题目', '````md', '```', '## 正确答案', '```', '````', '## 正确答案', 'B'),
  );
  assert.equal(s.answer, 'B');
  assert.match(s.question, /## 正确答案/);
});

test('answers that open with a block keep the number on its own line in the answer key', () => {
  const item = (answer) => ({
    mistake: mistake({ path: 'q' }),
    sections: { question: 'Q', answer, analysis: '' },
  });
  const key = (answer) =>
    review2
      .buildPaper(
        [item(answer)],
        { ...review2.DEFAULT_PAPER, includeAnalysis: false },
        '2026-10-30',
      )
      .split('## 参考答案')[1];
  assert.match(key('| a | b |\n|---|---|\n| 1 | 2 |'), /\*\*1\.\*\*\n\n\| a \| b \|/);
  assert.match(key('- 第一步\n- 第二步'), /\*\*1\.\*\*\n\n- 第一步/);
  assert.match(key('B'), /\*\*1\.\*\* B/);
});

test('batch patches read comma-separated and numeric lists as items', () => {
  const fm = { knowledge: '函数, 单调性', reason: ['计算失误', 2024] };
  review2.applyPatch(fm, { knowledge: ['导数', '函数'], reasons: ['审题错误'] });
  assert.deepEqual(fm.knowledge, ['函数', '单调性', '导数']);
  assert.deepEqual(fm.reason, ['计算失误', '2024', '审题错误']);
});

test('an exam lists only its own student’s mistakes when names repeat', () => {
  const exam = { name: '期中', student: '小明' };
  const list = [
    mistake({ path: 'a', exam: '期中', student: '小明' }),
    mistake({ path: 'b', exam: '期中', student: '小红' }),
    mistake({ path: 'c', exam: '期中', student: '' }),
  ];
  assert.deepEqual(
    examLib.examMistakes(exam, list).map((m) => m.path),
    ['a', 'c'],
  );
});

const queueLib = loadSource(`export { dueQueue } from './src/core/review';`);

test('the review queue puts the most overdue and hardest first and respects the cap', () => {
  const list = [
    mistake({ path: 'a', nextReview: '2026-10-29', difficulty: 2 }),
    mistake({ path: 'b', nextReview: '2026-10-20', difficulty: 1 }),
    mistake({ path: 'c', nextReview: '2026-10-29', difficulty: 5 }),
    mistake({ path: 'd', nextReview: '2026-11-20' }),
    mistake({ path: 'e', status: 'mastered', nextReview: '' }),
  ];
  const paths = (limit) => queueLib.dueQueue(list, '2026-10-30', limit).map((m) => m.path);
  assert.deepEqual(paths(0), ['b', 'c', 'a']);
  assert.deepEqual(paths(2), ['b', 'c']);
});

test('the cover lists subjects, causes and questions in paper order, then breaks the page', () => {
  const item = (subject, chapter) => ({
    mistake: mistake({ path: chapter, subject, chapter, reasons: ['计算失误'] }),
    sections: { question: `Q-${chapter}`, answer: '', analysis: '' },
  });
  const paper = core2.buildPaper(
    [item('数学', '函数'), item('物理', '受力'), item('数学', '集合')],
    { ...core2.DEFAULT_PAPER, cover: true },
    '2026-10-30',
  );
  assert.match(paper, /\*\*学科：\*\* 数学 2 题　物理 1 题/);
  assert.match(paper, /\*\*主要错因：\*\* 计算失误 3 题/);
  assert.match(paper, /1\. 数学 · 函数\n2\. 数学 · 集合\n3\. 物理 · 受力/);
  assert.ok(paper.indexOf('mneme-page-break') < paper.indexOf('Q-函数'));
  assert.doesNotMatch(
    core2.buildPaper([item('数学', '函数')], core2.DEFAULT_PAPER, '2026-10-30'),
    /目录/,
  );
});
const core2 = loadSource(`export { buildPaper, DEFAULT_PAPER } from './src/core/paper';`);

test('the index version moves only when its records may have changed', () => {
  const vault = fakeVault({ 'a.md': { type: 'mistake' }, 'n.md': { type: 'note' } });
  const index = new indexLib.MistakeIndex(vault);
  index.all();
  const start = index.version;
  index.update('n.md');
  index.remove('n.md');
  assert.equal(index.version, start, 'an unrelated note changes nothing');
  index.update('a.md');
  assert.equal(index.version, start + 1);
  index.remove('a.md');
  assert.equal(index.version, start + 2);
});

test('a big paper previews only its start', () => {
  const items = Array.from({ length: 5 }, (_, i) => ({
    mistake: mistake({ path: `q${i}` }),
    sections: { question: `Q${i}`, answer: `A${i}`, analysis: '' },
  }));
  const paper = core2.buildPaper(items, core2.DEFAULT_PAPER, '2026-10-30');
  const lib = loadSource(`export { previewPart } from './src/core/paper';`);
  const short = lib.previewPart(paper, 2);
  assert.equal(short.total, 5);
  assert.match(short.markdown, /Q1/);
  assert.doesNotMatch(short.markdown, /Q2|参考答案/);
  assert.match(short.markdown, /预览只显示前 2 题；保存和打印包含全部 5 题/);
  assert.equal(lib.previewPart(paper, 5).markdown, paper);
});

const archLib = loadSource(`
  export { SimilarIndex, similarMistakes } from './src/core/similar';
  export {
    EMPTY_FILTER,
    queryMistakes,
    filterMistakes,
    sortMistakes,
    activeDropdownFilterCount,
    hasActiveFilter,
  } from './src/core/filter';
  export { replaceSection, parseSections } from './src/core/note';
  export { writeMeta, applyPatch } from './src/core/metadata';
  export { ReviewSession } from './src/core/reviewSession';
`);

test('SimilarIndex matches similarMistakes exactly and scales to 5000 mistakes', () => {
  const subjects = ['数学', '物理', '化学', '英语'];
  const list = Array.from({ length: 5000 }, (_, i) =>
    mistake({
      path: `m/${i}.md`,
      title: `题${i}`,
      subject: subjects[i % 4],
      chapter: `第${i % 30}章`,
      qtype: i % 2 ? '解答题' : '单选题',
      knowledge: [`知识点${i % 80}`, `知识点${(i * 11) % 80}`],
      status: i % 5 === 0 ? 'mastered' : 'reviewing',
    }),
  );
  const idx = new archLib.SimilarIndex(list);
  for (const probe of [list[0], list[17], list[1234]]) {
    assert.deepEqual(
      idx.find(probe, 5).map((m) => m.path),
      archLib.similarMistakes(probe, list, 5).map((m) => m.path),
    );
  }
  const started = performance.now();
  for (let i = 0; i < 50; i++) idx.find(list[i], 5);
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 80, `SimilarIndex 50 queries took ${elapsed.toFixed(1)} ms`);
});

test('queryMistakes combines filtering and sorting, and tracks active filters', () => {
  const list = [
    mistake({ path: 'a', title: '二次函数', reasons: ['粗心大意'], difficulty: 2 }),
    mistake({ path: 'b', title: '导数', reasons: ['计算失误'], difficulty: 5, exam: '期中 数学' }),
  ];
  assert.equal(archLib.hasActiveFilter(archLib.EMPTY_FILTER), false);
  const filtered = { ...archLib.EMPTY_FILTER, subject: '数学', dueOnly: true };
  assert.equal(archLib.activeDropdownFilterCount(filtered), 2);
  assert.equal(archLib.hasActiveFilter(filtered), true);
  assert.deepEqual(
    archLib.queryMistakes(list, filtered, 'difficulty', '2026-10-30').map((m) => m.path),
    ['b', 'a'],
  );
  // Search matches exam name and error reason as well.
  assert.deepEqual(
    archLib
      .queryMistakes(list, { ...archLib.EMPTY_FILTER, search: '期中' }, 'newest', '2026-10-30')
      .map((m) => m.path),
    ['b'],
  );
});

test('ReviewSession undo reverts saved answers, requeued practice cards and skips', () => {
  const s = new archLib.ReviewSession([mistake({ path: 'a' }), mistake({ path: 'b' })]);
  assert.equal(s.canUndo, false);
  assert.equal(s.answer('again', 10), true);
  assert.equal(s.progress.total, 3);
  assert.equal(s.canUndo, true);
  const step1 = s.undo();
  assert.equal(step1.saved, true);
  assert.equal(step1.card.mistake.path, 'a');
  assert.deepEqual(s.progress, { done: 0, total: 2 });
  assert.equal(s.results.length, 0);

  s.skip();
  assert.equal(s.summary().skipped, 1);
  const step2 = s.undo();
  assert.equal(step2.action, 'skip');
  assert.equal(s.summary().skipped, 0);

  s.answer('good', 5, true);
  assert.equal(s.summary().graduated, 1);
});

test('replaceSection updates a section safely with CRLF, BOM and code fences', () => {
  const md = [
    '\uFEFF---',
    'type: mistake',
    '---',
    '',
    '## 题目',
    '',
    '```md',
    '## 反思',
    '代码块里的伪标题',
    '```',
    '',
    '## 反思',
    '',
    '旧反思',
    '',
  ].join('\r\n');
  const updated = archLib.replaceSection(md, 'reflection', '新反思：审题看清定义域');
  const parsed = archLib.parseSections(updated);
  assert.equal(parsed.reflection, '新反思：审题看清定义域');
  assert.match(parsed.question, /代码块里的伪标题/);

  // Appends missing section when absent.
  const withoutReflection = '---\ntype: mistake\n---\n\n## 题目\n\nQ\n';
  const appended = archLib.replaceSection(withoutReflection, 'reflection', '补记一条');
  assert.equal(archLib.parseSections(appended).reflection, '补记一条');
});

test('writeMeta and applyPatch handle exam wikilinks cleanly', () => {
  const fm = {};
  archLib.writeMeta(fm, {
    student: '',
    subject: '数学',
    grade: '高一',
    qtype: '解答题',
    chapter: '函数',
    knowledge: [],
    source: '',
    exam: '期中 数学',
    reasons: [],
    difficulty: 3,
  });
  assert.equal(fm.exam, '[[期中 数学]]');

  archLib.writeMeta(fm, {
    student: '',
    subject: '数学',
    grade: '高一',
    qtype: '解答题',
    chapter: '函数',
    knowledge: [],
    source: '',
    exam: '',
    reasons: [],
    difficulty: 3,
  });
  assert.equal('exam' in fm, false);

  archLib.applyPatch(fm, { exam: '期末 数学' });
  assert.equal(fm.exam, '[[期末 数学]]');
});
