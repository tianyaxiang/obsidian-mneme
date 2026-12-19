// First use in an empty vault: the welcome panel, sample data, and removing it again.
export const files = { '.obsidian/app.json': JSON.stringify({ nativeMenus: false }) };

export const pluginData = {};

// The same helpers as the library scenario.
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
    name: 'welcome',
    run: `async () => {
      await sbt.plugin().openLibrary();
      const welcome = await sbt.until(() => sbt.library()?.querySelector('.mneme-welcome'), 5000, 'welcome panel');
      return welcome.querySelectorAll('li').length + ' 个步骤，按钮：' + [...welcome.querySelectorAll('button')].map((b) => b.textContent).join(' / ');
    }`,
  },
  {
    name: 'create samples',
    run: `async () => {
      sbt.button(sbt.library().querySelector('.mneme-welcome'), '生成示例数据').click();
      await sbt.until(() => sbt.rows().length === 8, 15000, 'eight sample rows');
      const p = sbt.plugin();
      const exam = p.exams.scoped()[0];
      const linked = p.repository.all().filter((m) => m.exam === exam?.name).length;
      const due = p.repository.all().filter((m) => m.nextReview && m.status !== 'mastered').length;
      if (linked !== 3) throw new Error('linked: ' + linked);
      return '8 道示例错题，考试 ' + exam.name + ' 关联 ' + linked + ' 道，待复习 ' + due;
    }`,
  },
  {
    name: 'report with samples',
    run: `async () => {
      await sbt.plugin().openReport();
      const root = await sbt.until(() => app.workspace.getLeavesOfType('mneme-report')[0]?.view.contentEl, 5000, 'report');
      const tiles = [...root.querySelectorAll('.mneme-stat-value')].map((t) => t.textContent);
      if (tiles[1] === '0') throw new Error('no reviews in the report: ' + tiles.join(','));
      return '报告：新增 ' + tiles[0] + '，复习 ' + tiles[1] + '，掌握率 ' + tiles[2];
    }`,
  },
  {
    name: 'remove samples',
    run: `async () => {
      await sbt.plugin().openLibrary();
      if (!app.commands.executeCommandById('neurapress-mneme:remove-samples')) throw new Error('command unavailable');
      await sbt.until(() => sbt.library()?.querySelector('.mneme-welcome'), 15000, 'empty library again');
      const left = app.vault.getMarkdownFiles().filter((f) => f.path.startsWith('错题库/')).length;
      return '已删除，剩余笔记 ' + left;
    }`,
  },
];
