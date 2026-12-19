// Timing with a big book: 2000 mistakes, 300 knowledge points, 40 exams. Run on demand:
// MNEME_E2E=large pnpm test:obsidian
import { helpers as dialogHelpers } from './dialogs.e2e.mjs';

const SUBJECTS = ['数学', '物理', '化学', '英语', '语文', '生物'];
const TYPES = ['单选题', '填空题', '解答题', '计算题', '完形填空'];
const COUNT = 2000;

const pad = (n) => String(n).padStart(2, '0');
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const files = { '.obsidian/app.json': JSON.stringify({ nativeMenus: false }) };
for (let i = 0; i < COUNT; i++) {
  const subject = SUBJECTS[i % SUBJECTS.length];
  files[`错题库/${subject}/题${i}.md`] = [
    '---',
    'type: mistake',
    `subject: "${subject}"`,
    'grade: "高一"',
    `chapter: "第${i % 30}章"`,
    `qtype: "${TYPES[i % TYPES.length]}"`,
    `knowledge: ["知识点${i % 300}", "知识点${(i * 7) % 300}"]`,
    `exam: "[[考试${i % 40}]]"`,
    'reason: ["计算失误"]',
    `difficulty: ${(i % 5) + 1}`,
    'status: reviewing',
    `created: ${day(-(i % 90))}`,
    `next_review: ${day((i % 10) - 5)}`,
    'review_count: 2',
    'streak: 1',
    `history: ["${day(-20)}:again", "${day(-10)}:good"]`,
    '---',
    '',
    '## 题目',
    '',
    `第 ${i} 题：求函数 $y = x^2 - ${i}x + 1$ 的最小值，并说明理由。`,
    '',
    '## 正确答案',
    '',
    `$1 - ${i}^2/4$`,
    '',
  ].join('\n');
}
for (let i = 0; i < 40; i++) {
  files[`错题库/考试/考试${i}.md`] =
    `---\ntype: mneme-exam\nsubject: "数学"\ndate: ${day(-i)}\nscore: ${80 + (i % 20)}\nfull_score: 120\n---\n`;
}

export const pluginData = {};
export const helpers = dialogHelpers;

const timed = (body) => `async () => {
  const started = performance.now();
  const detail = await (async () => { ${body} })();
  return Math.round(performance.now() - started) + ' ms' + (detail ? '；' + detail : '');
}`;

export const steps = [
  {
    name: 'index 2000 mistakes',
    run: timed(`
      await sbt.until(() => sbt.plugin().repository.all().length === ${COUNT}, 60000, 'all mistakes');
    `),
  },
  {
    name: 'open library',
    run: timed(`
      await sbt.plugin().openLibrary();
      await sbt.until(() => sbt.rows().length, 20000, 'rows');
      const selects = sbt.library().querySelectorAll('.mneme-filters select');
      return sbt.rows().length + ' 行，筛选框 ' + selects.length + ' 个，考试选项 ' +
        Math.max(...[...selects].map((s) => s.options.length));
    `),
  },
  {
    name: 'select all',
    run: timed(`
      await sbt.activate();
      sbt.button(sbt.library(), '全选当前').click();
      await sbt.until(() => sbt.library().querySelector('.mneme-selection-bar'), 10000, 'selection bar');
    `),
  },
  {
    name: 'paper dialog with 2000 selected',
    run: timed(`
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '组卷打印').click();
      const m = await sbt.until(() => document.querySelector('.modal.mneme-paper-modal'), 10000, 'paper dialog');
      const frame = m.querySelector('iframe');
      await sbt.until(() => frame.contentDocument?.body?.classList.contains('mneme-preview'), 120000, 'the preview');
      return '预览题框 ' + frame.contentDocument.querySelectorAll('.mneme-question').length;
    `),
  },
  {
    name: 'change an option in the preview',
    run: timed(`
      const m = document.querySelector('.modal.mneme-paper-modal');
      const frame = m.querySelector('iframe');
      sbt.type(sbt.field(m, '打印版式', 'select'), '2');
      await sbt.until(() => frame.contentDocument?.body?.classList.contains('mneme-columns-2'), 120000, 'two columns');
      sbt.closeModals();
    `),
  },
  {
    name: 'auto pick dialog',
    run: timed(`
      await sbt.until(() => !document.querySelector('.modal.mneme-paper-modal'), 10000, 'paper closed');
      await sbt.activate();
      sbt.button(sbt.library(), '清空选择')?.click();
      sbt.button(sbt.library(), '智能组卷').click();
      const m = await sbt.until(() => [...document.querySelectorAll('.modal')].find((x) => x.textContent.includes('出题策略')), 10000, 'dialog');
      const knowledge = sbt.field(m, '知识点', 'select');
      sbt.type(knowledge, knowledge.options[5].value);
      await sbt.wait(100);
      const count = m.textContent.match(/将选出 (\\d+) 题/)?.[1];
      sbt.closeModals();
      return '知识点选项 ' + knowledge.options.length + '，选出 ' + count + ' 题';
    `),
  },
  {
    name: 'review dialog',
    run: timed(`
      await sbt.activate();
      app.commands.executeCommandById('neurapress-mneme:review-due');
      const m = await sbt.until(() => sbt.modal('mneme-review'), 10000, 'review');
      await sbt.until(() => m.querySelector('.mneme-review-question')?.textContent.trim(), 10000, 'card');
      const count = m.querySelector('.mneme-review-count').textContent;
      sbt.closeModals();
      return count;
    `),
  },
];
