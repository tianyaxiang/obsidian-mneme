// What the in-Obsidian run checks: the library, batch actions, review, print preview, grading, cards,
// report and students, as the real app draws and saves them.
const pad = (value) => String(value).padStart(2, '0');
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const today = day(0);

const mistake = ({ subject, qtype, knowledge, exam = '', question, answer }) =>
  [
    '---',
    'type: mistake',
    `subject: "${subject}"`,
    'grade: "高一"',
    'chapter: "函数"',
    `qtype: "${qtype}"`,
    `knowledge: [${knowledge.map((k) => `"${k}"`).join(', ')}]`,
    'source: ""',
    ...(exam ? [`exam: "[[${exam}]]"`] : []),
    'reason: ["计算失误"]',
    'difficulty: 3',
    'status: new',
    `created: ${day(-3)}`,
    'last_review: ""',
    `next_review: ${day(-1)}`,
    'review_count: 0',
    'streak: 0',
    '---',
    '',
    '```mneme',
    '```',
    '',
    '## 题目',
    '',
    question,
    '',
    '## 我的错解',
    '',
    '错解',
    '',
    '## 正确答案',
    '',
    answer,
    '',
    '## 解析',
    '',
    '解析内容',
    '',
  ].join('\n');

export const files = {
  '错题库/数学/最值.md': mistake({
    subject: '数学',
    qtype: '解答题',
    knowledge: ['函数', '最值'],
    exam: '期中 数学',
    question: '求 $y=x^2-2x+3$ 的最小值。\n\n![[q1.svg]]',
    answer: '2',
  }),
  '错题库/数学/单调性.md': mistake({
    subject: '数学',
    qtype: '单选题',
    knowledge: ['函数'],
    exam: '期中 数学',
    question: '下列函数在 R 上单调递增的是',
    answer: 'B',
  }),
  '错题库/物理/受力.md': mistake({
    subject: '物理',
    qtype: '计算题',
    knowledge: ['受力分析'],
    question: '求斜面上物体所受摩擦力。',
    answer: '5 N',
  }),
  '错题库/附件/q1.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#ddd"/><text x="10" y="35">y=x²</text></svg>',
  '错题库/考试/期中 数学.md': [
    '---',
    'type: mneme-exam',
    'subject: "数学"',
    `date: ${day(-5)}`,
    'score: 96',
    'full_score: 120',
    '---',
    '',
    '```mneme',
    '```',
    '',
  ].join('\n'),
  // alwaysUpdateLinks: a rename would otherwise wait on Obsidian's "Update links?" prompt.
  '.obsidian/app.json': JSON.stringify({ nativeMenus: false, alwaysUpdateLinks: true }),
};

export const pluginData = {};

/** Helpers for the steps, as `window.sbt` in Obsidian's window. */
export const helpers = `() => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (check, timeout = 10000, what = 'a condition') => {
    const deadline = Date.now() + timeout;
    for (;;) {
      const value = await check();
      if (value) return value;
      if (Date.now() > deadline) throw new Error('Timed out waiting for ' + what);
      await wait(100);
    }
  };
  const trustPlugins = async (id) => {
    const prompt = await until(
      () => document.querySelector('.modal-container.mod-confirmation') || app.plugins.plugins[id]?._loaded,
      20000,
      'the plugin or the prompt',
    );
    if (prompt instanceof HTMLElement) {
      [...prompt.querySelectorAll('button')].find((button) => !button.classList.contains('mod-cancel')).click();
      await until(() => !document.querySelector('.modal-container.mod-confirmation'), 5000, 'the prompt to close');
    }
    if (!app.plugins.plugins[id]) await app.plugins.enablePlugin(id);
    await until(() => app.plugins.plugins[id]?._loaded, 20000, 'the plugin');
    document.querySelector('.modal-container .modal-close-button')?.click();
    // Modals open in the active window: make the vault's window it again after the trust prompt.
    window.dispatchEvent(new FocusEvent('focus'));
    await until(() => activeDocument === document, 5000, 'the vault window to be active');
  };
  const plugin = () => app.plugins.plugins['neurapress-mneme'];
  const library = () => app.workspace.getLeavesOfType('mneme-library')[0]?.view.contentEl;
  const rows = () => [...(library()?.querySelectorAll('.mneme-row') ?? [])];
  const button = (root, text) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text));
  const modal = (cls) => document.querySelector('.modal.' + cls);
  const fm = (path) => app.metadataCache.getFileCache(app.vault.getAbstractFileByPath(path))?.frontmatter ?? {};
  const closeModals = () => {
    document.querySelectorAll('.modal-container .modal-close-button').forEach((b) => b.click());
    // Escape closes whatever is still open, as a user would.
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  };
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.stack ?? e.reason)));
  // Dialogs open in the active window; the test copy has no real focus, so make the vault's window it.
  const activate = async () => {
    window.dispatchEvent(new FocusEvent('focus'));
    const leaf = app.workspace.getLeavesOfType('mneme-library')[0];
    if (leaf) app.workspace.setActiveLeaf(leaf, { focus: true });
    await until(() => activeDocument === document, 5000, 'the vault window to be active');
  };
  window.sbt = { activate, errors, wait, until, trustPlugins, plugin, library, rows, button, modal, fm, closeModals };
}`;

export const steps = [
  {
    name: 'index',
    run: `async () => {
      const p = sbt.plugin();
      await sbt.until(() => p.repository.all().length === 3, 10000, 'three mistakes');
      // A fresh vault's notes are parsed one by one; the exam may come a moment after the mistakes.
      const exam = await sbt.until(() => p.exams.get('错题库/考试/期中 数学.md'), 10000, 'the exam');
      if (exam.score !== 96) throw new Error('exam score: ' + exam.score);
      const linked = p.repository.all().filter((m) => m.exam === '期中 数学').length;
      if (linked !== 2) throw new Error('linked mistakes: ' + linked);
      return '3 道错题，1 场考试，2 道关联';
    }`,
  },
  {
    name: 'library',
    run: `async () => {
      await sbt.plugin().openLibrary();
      await sbt.until(() => sbt.rows().length === 3, 10000, 'three rows');
      const due = sbt.library().querySelector('.mneme-stat-value:nth-child(1)');
      const tiles = [...sbt.library().querySelectorAll('.mneme-stat-value')].map((t) => t.textContent);
      const today = sbt.library().querySelector('.mneme-today');
      if (!today.textContent.includes('今天要复习 3 题') || !sbt.button(today, '开始复习')) throw new Error(today.textContent);
      const subject = [...sbt.library().querySelectorAll('.mneme-filters select')].find((s) => [...s.options].some((o) => o.value === '物理'));
      if (subject.offsetParent !== null) throw new Error('filters should start folded');
      sbt.button(sbt.library(), '筛选').click();
      if (subject.offsetParent === null) throw new Error('筛选 did not unfold the filters');
      sbt.button(sbt.library(), '筛选').click();
      return '列表 3 行，' + tiles.join(' / ');
    }`,
  },
  {
    name: 'filter',
    run: `async () => {
      const select = [...sbt.library().querySelectorAll('.mneme-filters select')]
        .find((s) => [...s.options].some((o) => o.value === '物理'));
      select.value = '数学';
      select.dispatchEvent(new Event('change'));
      await sbt.until(() => sbt.rows().length === 2, 5000, 'two math rows');
      const exam = [...sbt.library().querySelectorAll('.mneme-filters select')]
        .find((s) => [...s.options].some((o) => o.value === '期中 数学'));
      if (!exam) throw new Error('no exam filter');
      select.value = '';
      select.dispatchEvent(new Event('change'));
      await sbt.until(() => sbt.rows().length === 3, 5000, 'all rows again');
      return '按学科、考试筛选';
    }`,
  },
  {
    name: 'select keeps scroll and batch action',
    run: `async () => {
      const row = sbt.rows().find((r) => r.textContent.includes('受力'));
      const box = row.querySelector('input[type=checkbox]');
      box.click();
      await sbt.until(() => sbt.library().querySelector('.mneme-selection-bar'), 3000, 'selection bar');
      if (!row.isConnected) throw new Error('the list was redrawn on select');
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '标记为已掌握').click();
      await sbt.until(() => sbt.fm('错题库/物理/受力.md').status === 'mastered', 5000, 'mastered');
      await sbt.until(() => sbt.plugin().repository.get('错题库/物理/受力.md')?.status === 'mastered', 5000, 'index');
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '清空选择').click();
      return '勾选不重绘列表；批量标记已掌握已写入';
    }`,
  },
  {
    name: 'review',
    run: `async () => {
      await sbt.activate();
      const ran = app.commands.executeCommandById('neurapress-mneme:review-due');
      await sbt.wait(500);
      const m = sbt.modal('mneme-review');
      if (!m) {
        throw new Error(JSON.stringify({
          ran,
          modals: document.querySelectorAll('.modal').length,
          containers: [...document.querySelectorAll('.modal-container')].map((c) => c.className),
          active: activeDocument === document,
          errors: sbt.errors,
          due: sbt.plugin().repository.scoped().length,
        }));
      }
      await sbt.until(() => m.querySelector('.mneme-review-question')?.textContent.trim(), 5000, 'question');
      const count = m.querySelector('.mneme-review-count').textContent;
      sbt.button(m, '显示答案').click();
      const good = await sbt.until(() => sbt.button(m, '完全掌握'), 5000, 'grade buttons');
      if (!/天后|明天/.test(good.textContent)) throw new Error('no interval on button: ' + good.textContent);
      const path = sbt.plugin().repository.scoped().find((m) => m.status !== 'mastered' && m.reviewCount === 0).path;
      const title = m.querySelector('.mneme-review-question').textContent;
      good.click();
      await sbt.until(() => (sbt.fm('错题库/数学/最值.md').history ?? []).length || (sbt.fm('错题库/数学/单调性.md').history ?? []).length, 5000, 'history');
      sbt.closeModals();
      await sbt.until(() => !sbt.modal('mneme-review'), 3000, 'modal closed');
      return '复习 ' + count + '，答对后写入 history';
    }`,
  },
  {
    name: 'print preview',
    run: `async () => {
      await sbt.plugin().openLibrary();
      await sbt.activate();
      sbt.button(sbt.library(), '全选当前').click();
      await sbt.until(() => sbt.library().querySelector('.mneme-selection-bar'), 3000, 'selection');
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '组卷打印').click();
      const m = await sbt.until(() => sbt.modal('mneme-paper-modal'), 5000, 'paper modal');
      const frame = m.querySelector('iframe.mneme-preview-frame');
      const body = await sbt.until(
        () => frame.contentDocument?.body?.classList.contains('mneme-preview') && frame.contentDocument.body,
        15000,
        'preview',
      );
      const boxes = body.querySelectorAll('.mneme-question').length;
      const img = body.querySelector('img');
      const headings = [...body.querySelectorAll('h2, h3')].map((h) => h.textContent).join(' | ');
      if (boxes !== 3) throw new Error('question boxes: ' + boxes);
      if (body.textContent.includes('批改')) throw new Error('grading list in preview');
      return '预览 ' + boxes + ' 个题框，' + (img ? '含图片，' : '无图片，') + '分组：' + headings;
    }`,
  },
  {
    name: 'save paper',
    run: `async () => {
      const m = sbt.modal('mneme-paper-modal');
      sbt.button(m, '保存为笔记').click();
      const paper = await sbt.until(
        () => app.vault.getMarkdownFiles().find((f) => f.path.startsWith('错题库/组卷/')),
        5000,
        'saved paper',
      );
      return '已保存 ' + paper.path;
    }`,
  },
  {
    name: 'grading',
    run: `async () => {
      const file = app.vault.getMarkdownFiles().find((f) => f.path.startsWith('错题库/组卷/'));
      await sbt.until(() => sbt.fm(file.path).type === 'mneme-paper', 5000, 'paper indexed');
      const text = await app.vault.read(file);
      await app.vault.modify(file, text.replace('- [ ] 1.', '- [x] 1.'));
      await app.workspace.getLeaf(false).openFile(file);
      await sbt.wait(300);
      const ok = app.commands.executeCommandById('neurapress-mneme:grade-paper');
      if (!ok) throw new Error('grade command unavailable');
      await sbt.until(() => sbt.fm(file.path).graded, 5000, 'graded');
      return '批改回填：得分 ' + sbt.fm(file.path).score;
    }`,
  },
  {
    name: 'cards',
    run: `async () => {
      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(app.vault.getAbstractFileByPath('错题库/数学/最值.md'), { state: { mode: 'preview' } });
      const card = await sbt.until(() => leaf.view.containerEl.querySelector('.mneme-card .mneme-card-line'), 8000, 'mistake card');
      const marks = leaf.view.containerEl.querySelectorAll('.mneme-card-history span').length;
      await leaf.openFile(app.vault.getAbstractFileByPath('错题库/考试/期中 数学.md'), { state: { mode: 'preview' } });
      const exam = await sbt.until(() => leaf.view.containerEl.querySelector('.mneme-card-score'), 8000, 'exam card');
      const text = leaf.view.containerEl.querySelector('.mneme-card').textContent;
      if (!text.includes('80%') || !text.includes('本次错题 2 道')) throw new Error(text);
      return '错题卡片：' + card.textContent.slice(0, 20) + '…（' + marks + ' 条记录）；考试卡片：' + exam.textContent;
    }`,
  },
  {
    name: 'report',
    run: `async () => {
      await sbt.plugin().openReport();
      const root = await sbt.until(() => app.workspace.getLeavesOfType('mneme-report')[0]?.view.contentEl, 5000, 'report');
      const titles = [...root.querySelectorAll('.mneme-chart-title')].map((t) => t.textContent);
      if (!titles.some((t) => t.includes('数学考试成绩'))) throw new Error(titles.join(' | '));
      return titles.length + ' 个图表';
    }`,
  },
  {
    name: 'students',
    run: `async () => {
      const p = sbt.plugin();
      p.settings.students = ['小明', '小红'];
      await p.switchStudent('小明');
      const file = await p.repository.create({
        student: '小红', subject: '英语', grade: '初二', chapter: '', qtype: '完形填空', knowledge: [],
        source: '', reasons: [], difficulty: 3, question: 'Q', wrong: '', answer: '', analysis: '',
      });
      await sbt.until(() => p.repository.get(file.path), 5000, 'new note indexed');
      const forMing = p.repository.scoped().length;
      await p.switchStudent('小红');
      const forHong = p.repository.scoped().length;
      if (!file.path.startsWith('错题库/小红/英语/')) throw new Error(file.path);
      if (forHong !== forMing + 1) throw new Error(forMing + ' / ' + forHong);
      const switcher = sbt.library()?.querySelector('.mneme-student-switcher');
      return '小明 ' + forMing + ' 题，小红 ' + forHong + ' 题；路径 ' + file.path + (switcher ? '；有切换器' : '');
    }`,
  },
  {
    name: 'phone: library',
    run: `async () => {
      require('electron').remote.getCurrentWindow().setSize(400, 860);
      await sbt.wait(800);
      await sbt.plugin().openLibrary();
      app.workspace.leftSplit?.collapse();
      await sbt.wait(500);
      const root = sbt.library();
      const overflow = root.scrollWidth - root.clientWidth;
      return '宽 ' + window.innerWidth + '，横向溢出 ' + overflow + 'px';
    }`,
  },
  {
    name: 'phone: review',
    run: `async () => {
      await sbt.activate();
      const p = sbt.plugin();
      app.commands.executeCommandById('neurapress-mneme:review-due');
      const m = await sbt.until(() => sbt.modal('mneme-review'), 5000, 'review modal');
      await sbt.wait(500);
      sbt.button(m, '显示答案')?.click();
      await sbt.wait(800);
      return '宽 ' + m.getBoundingClientRect().width + '，溢出 ' + (m.scrollWidth - m.clientWidth) + 'px';
    }`,
  },
  {
    name: 'phone: paper',
    run: `async () => {
      sbt.closeModals();
      await sbt.wait(300);
      await sbt.activate();
      sbt.button(sbt.library(), '全选当前')?.click();
      await sbt.wait(200);
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '组卷打印').click();
      const m = await sbt.until(() => sbt.modal('mneme-paper-modal'), 5000, 'paper modal');
      await sbt.wait(2500);
      const background = getComputedStyle(m.querySelector('.mneme-paper-buttons')).backgroundColor;
      if (background === 'rgba(0, 0, 0, 0)') throw new Error('the pinned buttons are transparent');
      return '宽 ' + m.getBoundingClientRect().width + '；按钮栏背景 ' + background;
    }`,
  },
  {
    name: 'phone: card',
    run: `async () => {
      sbt.closeModals();
      await sbt.wait(300);
      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(app.vault.getAbstractFileByPath('错题库/考试/期中 数学.md'), { state: { mode: 'preview' } });
      await sbt.until(() => leaf.view.containerEl.querySelector('.mneme-card-score'), 8000, 'exam card');
      return 'ok';
    }`,
  },
  {
    name: 'settings',
    run: `async () => {
      require('electron').remote.getCurrentWindow().setSize(1200, 860);
      await sbt.wait(500);
      await sbt.activate();
      app.setting.open();
      app.setting.openTabById('neurapress-mneme');
      // Recent Obsidian shows settings in its own layout, not a .modal: read the tab's own content.
      const tab = await sbt.until(
        () => app.setting.activeTab?.id === 'neurapress-mneme' && app.setting.activeTab.containerEl.textContent.includes('复习间隔') && app.setting.activeTab,
        5000,
        'the settings tab',
      );
      const names = [...tab.containerEl.querySelectorAll('.setting-item-name')].map((n) => n.textContent);
      const headings = (tab.getSettingDefinitions?.() ?? []).map((d) => d.heading);
      app.setting.close();
      for (const expected of ['错题文件夹', '学生', '错因', '复习间隔（天）']) {
        if (!names.includes(expected)) throw new Error('missing ' + expected + ': ' + names.join(' | '));
      }
      return '分组 ' + headings.join(' / ') + '；' + names.filter(Boolean).length + ' 项：' + names.filter(Boolean).join('、');
    }`,
  },
];
