// Every dialog, driven as a user would: typing, choosing, pasting and picking photos, and keys.
import { files as libraryFiles, helpers as libraryHelpers } from './library.e2e.mjs';

export const files = libraryFiles;
export const pluginData = {};

/** The library helpers, plus form filling and fake photos. */
export const helpers = `() => {
  (${libraryHelpers})();
  /** The control of the setting row named \`name\` in \`root\`. */
  const field = (root, name, selector = 'input, textarea, select') => {
    const row = [...root.querySelectorAll('.setting-item')].find(
      (item) => item.querySelector('.setting-item-name')?.textContent === name,
    );
    if (!row) throw new Error('no setting ' + name);
    return row.querySelector(selector);
  };
  const type = (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // A 1×1 PNG, as a photo from the camera would arrive.
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const photo = (name) =>
    new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], name, { type: 'image/png' });
  const photos = (...names) => {
    const transfer = new DataTransfer();
    for (const name of names) transfer.items.add(photo(name));
    return transfer;
  };
  const images = () => app.vault.getFiles().filter((f) => f.extension === 'png').length;
  const key = (key) =>
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code: key === ' ' ? 'Space' : 'Digit' + key, bubbles: true }));
  Object.assign(window.sbt, { field, type, photos, images, key });
}`;

export const steps = [
  {
    name: 'add mistake with pasted photo',
    run: `async () => {
      const p = sbt.plugin();
      await sbt.until(() => p.repository.all().length === 3, 10000, 'the vault');
      await sbt.plugin().openLibrary();
      await sbt.activate();
      app.commands.executeCommandById('neurapress-mneme:add-mistake');
      const m = await sbt.until(() => document.querySelector('.modal.mod-mneme-add, .modal:has(.mneme-add)'), 5000, 'add dialog');
      const root = m.querySelector('.mneme-add') ?? m;
      sbt.type(sbt.field(root, '章节'), '导数');
      sbt.type(sbt.field(root, '知识点'), '导数，切线');
      sbt.button(root, '计算失误').click();
      const question = sbt.field(root, '题目', 'textarea');
      sbt.type(question, '求曲线 y=x^3 在 x=1 处的切线方程。');
      const before = sbt.images();
      question.dispatchEvent(new ClipboardEvent('paste', { clipboardData: sbt.photos('shot.png'), bubbles: true }));
      await sbt.until(() => sbt.images() === before + 1 && root.querySelector('.mneme-thumb'), 5000, 'the pasted photo');
      if (!question.value.includes('![[')) throw new Error('no embed: ' + question.value);
      sbt.type(sbt.field(root, '正确答案', 'textarea'), 'y = 3x - 2');
      sbt.button(root, '创建并打开').click();
      const note = await sbt.until(
        () => p.repository.all().find((m) => m.chapter === '导数'),
        5000,
        'the new mistake',
      );
      const text = await app.vault.read(app.vault.getAbstractFileByPath(note.path));
      if (!/## 题目\\n\\n求曲线[^]*!\\[\\[/.test(text)) throw new Error(text.slice(0, 400));
      // The opened note's card describes the new mistake, not "not a mistake note".
      const cardText = await sbt.until(() => {
        const card = app.workspace.activeLeaf?.view.containerEl.querySelector('.mneme-card');
        return card && card.textContent.includes('未复习') && card.textContent;
      }, 8000, 'the new note card');
      if (cardText.includes('不是错题')) throw new Error(cardText);
      return note.path + '：知识点 ' + note.knowledge.join('、') + '，错因 ' + note.reasons.join('、') + '，含图片';
    }`,
  },
  {
    name: 'cancelled add removes its photo',
    run: `async () => {
      await sbt.activate();
      const before = sbt.images();
      app.commands.executeCommandById('neurapress-mneme:add-mistake');
      const m = await sbt.until(() => document.querySelector('.modal:has(.mneme-add)'), 5000, 'add dialog');
      const question = sbt.field(m, '题目', 'textarea');
      question.dispatchEvent(new ClipboardEvent('paste', { clipboardData: sbt.photos('tmp.png'), bubbles: true }));
      await sbt.until(() => sbt.images() === before + 1, 5000, 'the photo saved');
      sbt.closeModals();
      await sbt.until(() => !document.querySelector('.modal:has(.mneme-add)'), 3000, 'dialog closed');
      await sbt.until(() => sbt.images() === before, 5000, 'the photo removed');
      return '取消后图片已移除';
    }`,
  },
  {
    name: 'edit one mistake',
    run: `async () => {
      await sbt.plugin().openLibrary();
      await sbt.activate();
      const row = await sbt.until(() => sbt.rows().find((r) => r.textContent.includes('受力')), 5000, 'row');
      [...row.querySelectorAll('a')].find((a) => a.textContent === '编辑').click();
      const m = await sbt.until(() => [...document.querySelectorAll('.modal')].find((x) => x.textContent.includes('编辑错题')), 5000, 'edit dialog');
      const chapter = sbt.field(m, '章节');
      if (chapter.value !== '函数') throw new Error('chapter not prefilled: ' + chapter.value);
      sbt.type(chapter, '摩擦力');
      sbt.button(m, '保存').click();
      await sbt.until(() => sbt.fm('错题库/物理/受力.md').chapter === '摩擦力', 5000, 'saved');
      const fm = sbt.fm('错题库/物理/受力.md');
      if (fm.subject !== '物理' || fm.knowledge?.[0] !== '受力分析') throw new Error(JSON.stringify(fm));
      return '章节改为 摩擦力，其他字段保留';
    }`,
  },
  {
    name: 'batch edit appends',
    run: `async () => {
      await sbt.activate();
      for (const r of sbt.rows().filter((r) => r.textContent.includes('单调性') || r.textContent.includes('最值'))) {
        r.querySelector('input[type=checkbox]').click();
      }
      const bar = await sbt.until(() => sbt.library().querySelector('.mneme-selection-bar'), 3000, 'selection');
      sbt.button(bar, '批量编辑').click();
      const m = await sbt.until(() => [...document.querySelectorAll('.modal')].find((x) => x.textContent.includes('批量编辑')), 5000, 'batch dialog');
      sbt.type(sbt.field(m, '追加知识点'), '综合');
      sbt.button(m, '审题错误').click();
      sbt.button(m, '保存').click();
      await sbt.until(() => (sbt.fm('错题库/数学/最值.md').knowledge ?? []).includes('综合'), 5000, 'appended');
      const a = sbt.fm('错题库/数学/最值.md');
      const b = sbt.fm('错题库/数学/单调性.md');
      if (!a.knowledge.includes('最值') || !b.knowledge.includes('综合') || !b.reason.includes('审题错误') || !b.reason.includes('计算失误'))
        throw new Error(JSON.stringify([a.knowledge, b.knowledge, b.reason]));
      if (a.subject !== '数学') throw new Error('subject changed: ' + a.subject);
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '清空选择').click();
      return '两题追加知识点与错因，原有内容保留';
    }`,
  },
  {
    name: 'new exam',
    run: `async () => {
      await sbt.activate();
      app.commands.executeCommandById('neurapress-mneme:new-exam');
      const m = await sbt.until(() => [...document.querySelectorAll('.modal')].find((x) => x.textContent.includes('新建考试')), 5000, 'exam dialog');
      sbt.type(sbt.field(m, '考试名称'), '月考 物理');
      sbt.type(sbt.field(m, '学科', 'select'), '物理');
      const [score, full] = sbt.field(m, '得分 / 满分', 'input').closest('.setting-item').querySelectorAll('input');
      sbt.type(score, '81');
      sbt.type(full, '100');
      sbt.button(m, '创建').click();
      const exam = await sbt.until(() => sbt.plugin().exams.scoped().find((e) => e.name === '月考 物理'), 5000, 'the exam');
      if (exam.subject !== '物理' || exam.score !== 81 || exam.fullScore !== 100) throw new Error(JSON.stringify(exam));
      return exam.path + '：' + exam.score + '/' + exam.fullScore;
    }`,
  },
  {
    name: 'batch capture from the exam card',
    run: `async () => {
      const leaf = app.workspace.getLeaf(false);
      const exam = sbt.plugin().exams.scoped().find((e) => e.name === '月考 物理');
      await leaf.openFile(app.vault.getAbstractFileByPath(exam.path), { state: { mode: 'preview' } });
      const card = await sbt.until(() => leaf.view.containerEl.querySelector('.mneme-card .mneme-card-score')?.closest('.mneme-card'), 8000, 'exam card');
      await sbt.activate();
      sbt.button(card, '录入本次错题').click();
      const m = await sbt.until(() => [...document.querySelectorAll('.modal')].find((x) => x.textContent.includes('录入错题：月考 物理')), 5000, 'capture dialog');
      const input = m.querySelector('.mneme-drop input[type=file]');
      input.files = sbt.photos('p1.png', 'p2.png').files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await sbt.until(() => m.querySelectorAll('.mneme-capture-item').length === 2, 3000, 'two thumbnails');
      sbt.button(m, '生成 2 道错题').click();
      const made = await sbt.until(() => {
        const list = sbt.plugin().repository.all().filter((x) => x.exam === '月考 物理');
        return list.length === 2 && list;
      }, 10000, 'two linked mistakes');
      if (made.some((x) => x.subject !== '物理' || x.source !== '月考 物理')) throw new Error(JSON.stringify(made));
      await sbt.until(() => card.isConnected && card.textContent.includes('本次错题 2 道') || leaf.view.containerEl.textContent.includes('本次错题 2 道'), 5000, 'card updated');
      return '生成 2 道，关联考试，卡片已更新';
    }`,
  },
  {
    name: 'auto pick',
    run: `async () => {
      await sbt.plugin().openLibrary();
      await sbt.activate();
      sbt.button(sbt.library(), '智能组卷').click();
      const m = await sbt.until(() => [...document.querySelectorAll('.modal')].find((x) => x.textContent.includes('出题策略')), 5000, 'auto pick dialog');
      sbt.type(sbt.field(m, '学科', 'select'), '物理');
      const count = await sbt.until(() => m.textContent.match(/将选出 (\\d+) 题/)?.[1], 3000, 'the count');
      sbt.button(m, '下一步').click();
      const paper = await sbt.until(() => document.querySelector('.modal.mneme-paper-modal'), 5000, 'paper dialog');
      const title = paper.querySelector('.modal-title').textContent;
      if (!title.includes(count + ' 题')) throw new Error(title + ' vs ' + count);
      return '物理选出 ' + count + ' 题 → ' + title;
    }`,
  },
  {
    name: 'notebook layout in two columns',
    run: `async () => {
      const m = document.querySelector('.modal.mneme-paper-modal');
      sbt.type(sbt.field(m, '答案', 'select'), 'notebook');
      sbt.type(sbt.field(m, '打印版式', 'select'), '2');
      const frame = m.querySelector('iframe');
      const body = await sbt.until(() => {
        const b = frame.contentDocument?.body;
        return b?.classList.contains('mneme-columns-2') && b.querySelector('.mneme-notebook-title') && b;
      }, 10000, 'notebook preview in two columns');
      const titles = [...body.querySelectorAll('.mneme-notebook-title')].map((t) => t.textContent);
      if (body.textContent.includes('参考答案')) throw new Error('answer key in a notebook');
      // Section headings travel with the first question below them.
      const loose = [...body.querySelectorAll('h2, h3')].filter((h) => !h.closest('.mneme-question'));
      if (loose.length) throw new Error('headings outside a question box: ' + loose.map((h) => h.textContent).join(', '));
      return '双栏，' + titles.length + ' 个小标题：' + [...new Set(titles)].join('、');
    }`,
  },
  {
    name: 'cover and contents',
    run: `async () => {
      const m = document.querySelector('.modal.mneme-paper-modal');
      sbt.field(m, '封面与目录', '.checkbox-container').click();
      const frame = m.querySelector('iframe');
      const body = await sbt.until(() => {
        const b = frame.contentDocument?.body;
        return b?.textContent.includes('主要错因') && b;
      }, 10000, 'the cover in the preview');
      const items = body.querySelectorAll('ol li').length;
      const breakBeforeQuestions = body.querySelector('.mneme-page-break')
        ?.compareDocumentPosition(body.querySelector('.mneme-question')) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (!items || !breakBeforeQuestions) throw new Error('items ' + items + ', break ' + breakBeforeQuestions);
      // Columns live inside each page's section: a break inside columns would only change column.
      const pages = [...body.querySelectorAll('.mneme-print-holder > .mneme-page')];
      if (pages.length < 2 || !pages[0].classList.contains('mneme-page-plain') || !pages[1].querySelector('.mneme-question'))
        throw new Error('pages: ' + pages.map((p) => p.className).join(' | '));
      return '目录 ' + items + ' 项，题目另起一页';
    }`,
  },
  {
    name: 'review by keyboard',
    run: `async () => {
      sbt.closeModals();
      // The paper dialog must be gone, or it would take the keys meant for the review.
      await sbt.until(() => !document.querySelector('.modal.mneme-paper-modal'), 3000, 'paper dialog closed');
      await sbt.activate();
      app.commands.executeCommandById('neurapress-mneme:review-due');
      const m = await sbt.until(() => sbt.modal('mneme-review'), 5000, 'review');
      await sbt.until(() => m.querySelector('.mneme-review-question')?.textContent.trim(), 5000, 'question');
      const first = m.querySelector('.mneme-review-count').textContent;
      const place = () => Math.round(m.getBoundingClientRect().height) + '/' + Math.round(m.querySelector('.mneme-review-actions').getBoundingClientRect().bottom);
      const before = place();
      sbt.key(' ');
      // The answer renders asynchronously (math, similar questions): wait for it.
      await sbt.until(() => sbt.button(m, '完全掌握'), 5000, 'answer shown by Space');
      if (place() !== before) throw new Error('moved on reveal: ' + before + ' → ' + place());
      sbt.key('3');
      await sbt.until(() => m.querySelector('.mneme-review-count')?.textContent !== first || m.textContent.includes('本轮复习完成'), 5000, 'next card by 3');
      await sbt.wait(500);
      if (place() !== before) throw new Error('moved on next card: ' + before + ' → ' + place());
      // Keys typed into the answer box stay text.
      const box = m.querySelector('.mneme-attempt');
      if (box) {
        box.focus();
        box.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
        if (sbt.button(m, '完全掌握')) throw new Error('Space in the answer box revealed the answer');
      }
      sbt.closeModals();
      return '空格显示答案，3 记为完全掌握；作答框内按键不触发';
    }`,
  },
  {
    name: 'grading after a rename, triggered twice',
    run: `async () => {
      const p = sbt.plugin();
      const history = (path) => (sbt.fm(path).history ?? []).length;
      const a = '错题库/数学/最值.md';
      const b = '错题库/数学/单调性.md';
      const paper = await p.papers.save(
        await p.papers.compose([p.repository.get(a), p.repository.get(b)], { ...p.settings.paper, variants: 0 }),
      );
      // The question is renamed after the paper was printed; Obsidian rewrites the paper's link.
      await app.fileManager.renameFile(app.vault.getAbstractFileByPath(a), '错题库/数学/最值（订正）.md');
      const moved = '错题库/数学/最值（订正）.md';
      await sbt.until(() => p.repository.get(moved), 5000, 'renamed note indexed');
      await sbt.until(async () => (await app.vault.read(paper)).includes('最值（订正）'), 5000, 'paper link updated');
      const before = [history(moved), history(b)];
      await app.vault.process(paper, (text) => text.replace(/- \\[ \\] 1\\./, '- [x] 1.'));
      await app.workspace.getLeaf(false).openFile(paper);
      await sbt.wait(300);
      // Two quick runs, as a double hotkey press would make.
      app.commands.executeCommandById('neurapress-mneme:grade-paper');
      app.commands.executeCommandById('neurapress-mneme:grade-paper');
      await sbt.until(() => sbt.fm(paper.path).score, 5000, 'graded');
      await sbt.wait(1000);
      const after = [history(moved), history(b)];
      if (after[0] !== before[0] + 1 || after[1] !== before[1] + 1)
        throw new Error('history before ' + before + ' after ' + after);
      const count = sbt.fm(moved).review_count;
      if (count !== after[0]) throw new Error('review_count ' + count + ' vs history ' + after[0]);
      return '改名后仍找到原题；连按两次只记一次（得分 ' + sbt.fm(paper.path).score + '）';
    }`,
  },
  {
    name: 'keys while the next card loads do nothing',
    run: `async () => {
      const p = sbt.plugin();
      const due = p.repository.scoped().filter((m) => m.status !== 'mastered').slice(0, 2);
      const counts = () => due.map((m) => (sbt.fm(m.path).history ?? []).length);
      const before = counts();
      await sbt.activate();
      // Open a review of exactly these two through the library's selection.
      await p.openLibrary();
      await sbt.activate();
      for (const r of sbt.rows()) {
        const box = r.querySelector('input[type=checkbox]');
        const pick = due.some((m) => r.textContent.includes(m.title));
        if (box.checked !== pick) box.click();
      }
      sbt.button(sbt.library().querySelector('.mneme-selection-bar'), '复习').click();
      const m = await sbt.until(() => sbt.modal('mneme-review'), 5000, 'review');
      await sbt.until(() => m.querySelector('.mneme-review-question')?.textContent.trim(), 5000, 'first card');
      sbt.key(' ');
      await sbt.until(() => sbt.button(m, '完全掌握'), 5000, 'answer');
      // Grade, then at once press Space and 2 again while the next card is still loading.
      sbt.key('3');
      sbt.key(' ');
      sbt.key('2');
      sbt.key('s');
      // The metadata cache follows the write after a moment: wait for the review, then for strays.
      const total = () => counts().reduce((x, y, i) => x + y - before[i], 0);
      await sbt.until(() => total() > 0, 8000, 'the review to be saved');
      await sbt.wait(1000);
      const after = counts();
      const graded = after.map((n, i) => n - before[i]);
      const cards = m.querySelectorAll('.mneme-review-question').length;
      sbt.closeModals();
      if (graded.reduce((x, y) => x + y, 0) !== 1) throw new Error('graded ' + graded + ' (want one review in total)');
      if (cards !== 1) throw new Error(cards + ' cards drawn');
      return '只记录 1 次，界面只有 1 张卡片';
    }`,
  },
];
