import {
  ItemView,
  Menu,
  Notice,
  debounce,
  type ViewStateResult,
  type WorkspaceLeaf,
} from 'obsidian';
import { BATCH_ACTIONS, type BatchAction } from '../core/batchActions';
import {
  activeDropdownFilterCount,
  distinct,
  EMPTY_FILTER,
  hasActiveFilter,
  queryMistakes,
  SORTS,
  stats,
  type MistakeFilter,
  type SortKey,
} from '../core/filter';
import { STATUS_LABELS, type Mistake } from '../core/model';
import { QUESTION_TYPES } from '../core/questionTypes';
import { dueQueue, isDue } from '../core/review';
import type { SimilarIndex } from '../core/similar';
import { MNEME_ICON } from '../icon';
import type { Mneme } from '../mneme';
import { today } from '../services/mistakeRepository';
import { AddMistakeModal } from './AddMistakeModal';
import { AutoPickModal } from './AutoPickModal';
import { BatchCaptureModal } from './BatchCaptureModal';
import { EditMistakeModal } from './EditMistakeModal';
import { ExamModal } from './ExamModal';
import { PaperModal } from './PaperModal';
import { createSamples } from './samples';
import { renderStudentSwitcher } from './studentSwitcher';
import { confirmAction, createButton, renderStatTiles } from './ui';

export const VIEW_TYPE_LIBRARY = 'mneme-library';

/** Rows drawn at a time; long lists grow with 加载更多. */
const PAGE = 50;

type DropdownFilterKey = 'subject' | 'grade' | 'qtype' | 'exam' | 'reason' | 'status';

interface LibraryViewState extends Record<string, unknown> {
  filter?: Partial<MistakeFilter>;
  sort?: SortKey;
}

/** Updates a <select>'s options in place while keeping its current selection intact. */
function syncSelectOptions(select: HTMLSelectElement, entries: [string, string][], value: string) {
  const signature = entries.map(([v, t]) => `${v}\0${t}`).join('\n');
  if (select.dataset.optionsSig !== signature) {
    select.empty();
    for (const [v, text] of entries) select.createEl('option', { value: v, text });
    select.dataset.optionsSig = signature;
  }
  select.value = value;
}

/**
 * The mistake book: statistics, filters, and a list to pick questions from for review, a paper,
 * or batch changes. Selecting rows redraws only the toolbar and the row, so the list keeps its place.
 */
export class LibraryView extends ItemView {
  private filter: MistakeFilter = { ...EMPTY_FILTER };
  private sort: SortKey = 'newest';
  private selected = new Set<string>();
  private all: Mistake[] = [];
  private visible: Mistake[] = [];
  private shown = PAGE;

  private todayEl!: HTMLElement;
  private statsEl!: HTMLElement;
  private filtersEl!: HTMLElement;
  private activeFiltersEl!: HTMLElement;
  private toolbarEl!: HTMLElement;
  private listEl!: HTMLElement;

  // Persistent filter controls so vault refreshes never steal search focus or fold state.
  private filterBuilt = false;
  private studentHost!: HTMLElement;
  private filterToggleBtn!: HTMLButtonElement;
  private selects: Partial<Record<DropdownFilterKey, HTMLSelectElement>> = {};
  private sortSelect!: HTMLSelectElement;
  private searchInput!: HTMLInputElement;
  private dueCheckbox!: HTMLInputElement;

  private searchLater = debounce(
    () => {
      this.renderActiveFilters();
      this.refreshList();
    },
    200,
    true,
  );

  constructor(
    leaf: WorkspaceLeaf,
    private mneme: Mneme,
  ) {
    super(leaf);
  }

  getViewType() {
    return VIEW_TYPE_LIBRARY;
  }
  getDisplayText() {
    return '错题库';
  }
  getIcon() {
    return MNEME_ICON;
  }

  getState(): LibraryViewState {
    return { filter: { ...this.filter }, sort: this.sort };
  }

  async setState(state: LibraryViewState, result: ViewStateResult): Promise<void> {
    if (state?.filter && typeof state.filter === 'object') {
      this.filter = { ...EMPTY_FILTER, ...state.filter };
    }
    if (state?.sort && state.sort in SORTS) {
      this.sort = state.sort;
    }
    await super.setState(state, result);
    if (this.listEl) this.refresh();
  }

  /** Applies a filter from another view (e.g. clicking a subject in ReportView or an ExamCard). */
  applyFilter(patch: Partial<MistakeFilter>): void {
    this.filter = { ...EMPTY_FILTER, ...patch };
    this.shown = PAGE;
    if (this.listEl) {
      this.syncFilters();
      this.renderStats();
      this.renderActiveFilters();
      this.refreshList(true);
    }
  }

  async onOpen(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass('mneme-library');
    this.filterBuilt = false;
    this.todayEl = root.createDiv('mneme-today');
    this.statsEl = root.createDiv();
    this.filtersEl = root.createDiv('mneme-filters');
    this.activeFiltersEl = root.createDiv('mneme-active-filters');
    this.toolbarEl = root.createDiv('mneme-toolbar');
    this.listEl = root.createDiv('mneme-list');
    this.refresh();
  }

  /** Re-reads the vault and redraws everything, keeping the scroll position and input focus. */
  refresh(): void {
    if (!this.listEl) return;
    const scroll = this.contentEl.scrollTop;
    this.all = this.mneme.repository.scoped();
    const known = new Set(this.all.map((m) => m.path));
    for (const path of this.selected) if (!known.has(path)) this.selected.delete(path);
    // An empty book shows only the welcome panel: zeros and filters would be noise.
    const empty = !this.all.length;
    this.statsEl.toggle(!empty);
    this.filtersEl.toggle(!empty);
    this.activeFiltersEl.toggle(!empty && hasActiveFilter(this.filter));
    this.renderStats();
    this.syncFilters();
    this.renderActiveFilters();
    this.refreshList(false);
    this.contentEl.scrollTop = scroll;
  }

  /** Applies the filters and sort in one pass; `reset` goes back to the first page. */
  private refreshList(reset = true): void {
    if (reset) this.shown = PAGE;
    this.visible = queryMistakes(this.all, this.filter, this.sort, today());
    this.renderToolbar();
    this.renderList();
  }

  private selectedMistakes(): Mistake[] {
    return this.all.filter((m) => this.selected.has(m.path));
  }

  private renderStats(): void {
    const root = this.statsEl;
    root.empty();
    const day = today();
    const s = stats(this.all, day);
    const rate = s.total ? Math.round((s.mastered / s.total) * 100) : 0;
    renderStatTiles(root, [
      { label: '错题', value: s.total },
      { label: '已掌握', value: s.mastered, hint: `掌握率 ${rate}%` },
      { label: '主要错因', value: s.reasons[0]?.[0] ?? '—' },
    ]);

    // When filtered to a subject, show that subject's weak knowledge points instead of all subjects.
    const scopedForKnowledge = this.filter.subject
      ? this.all.filter((m) => m.subject === this.filter.subject)
      : this.all;
    const knowledge = this.filter.subject ? stats(scopedForKnowledge, day).knowledge : s.knowledge;
    if (!knowledge.length) return;

    const weak = root.createDiv('mneme-weak');
    weak.createSpan({
      text: this.filter.subject
        ? `${this.filter.subject}知识点掌握度（弱→强）：`
        : '知识点掌握度（弱→强）：',
    });
    for (const { name, total, mastered } of knowledge.slice(0, 10)) {
      const percent = Math.round((mastered / total) * 100);
      const chip = weak.createEl('button', {
        cls: 'mneme-chip mneme-mastery',
        text: `${name} ${percent}%`,
        attr: { title: `${mastered}/${total} 已掌握` },
      });
      chip.style.setProperty('--mneme-mastery', `${percent}%`);
      chip.toggleClass('is-active', this.filter.knowledge === name);
      chip.addEventListener('click', () => {
        this.filter = {
          ...this.filter,
          knowledge: this.filter.knowledge === name ? '' : name,
        };
        this.renderStats();
        this.renderActiveFilters();
        this.refreshList();
      });
    }
  }

  private buildFiltersOnce(): void {
    if (this.filterBuilt) return;
    this.filterBuilt = true;
    const bar = this.filtersEl;
    bar.empty();

    this.studentHost = bar.createSpan('mneme-student-host');
    this.filterToggleBtn = bar.createEl('button', { cls: 'mneme-filter-toggle', text: '筛选' });
    this.filterToggleBtn.addEventListener('click', () =>
      bar.toggleClass('is-open', !bar.hasClass('is-open')),
    );

    const makeFilterSelect = (key: DropdownFilterKey) => {
      const el = bar.createEl('select', { cls: 'dropdown' });
      el.addEventListener('change', () => {
        this.filter = { ...this.filter, [key]: el.value };
        this.updateFilterToggleLabel();
        if (key === 'subject') this.renderStats();
        this.renderActiveFilters();
        this.refreshList();
      });
      this.selects[key] = el;
    };

    makeFilterSelect('subject');
    makeFilterSelect('grade');
    makeFilterSelect('qtype');
    makeFilterSelect('exam');
    makeFilterSelect('reason');
    makeFilterSelect('status');

    this.sortSelect = bar.createEl('select', { cls: 'dropdown' });
    syncSelectOptions(
      this.sortSelect,
      Object.entries(SORTS).map(([key, sort]): [string, string] => [key, `排序：${sort.label}`]),
      this.sort,
    );
    this.sortSelect.addEventListener('change', () => {
      this.sort = this.sortSelect.value as SortKey;
      this.refreshList();
    });

    this.searchInput = bar.createEl('input', {
      type: 'search',
      placeholder: '搜索标题、章节、知识点、来源、错因',
    });
    this.searchInput.addEventListener('input', () => {
      this.filter = { ...this.filter, search: this.searchInput.value };
      this.searchLater();
    });

    const due = bar.createEl('label', { cls: 'mneme-due-toggle' });
    this.dueCheckbox = due.createEl('input', { type: 'checkbox' });
    due.appendText('只看待复习');
    this.dueCheckbox.addEventListener('change', () => {
      this.filter = { ...this.filter, dueOnly: this.dueCheckbox.checked };
      this.updateFilterToggleLabel();
      this.renderActiveFilters();
      this.refreshList();
    });
  }

  private updateFilterToggleLabel(): void {
    if (!this.filterToggleBtn) return;
    const active = activeDropdownFilterCount(this.filter);
    this.filterToggleBtn.setText(active ? `筛选（${active}）` : '筛选');
    this.filterToggleBtn.toggleClass('is-active', active > 0);
  }

  private syncFilters(): void {
    this.buildFiltersOnce();
    this.studentHost.empty();
    renderStudentSwitcher(this.studentHost, this.mneme);

    const { settings } = this.mneme;
    const all = this.all;
    const pairs = (values: string[]) => values.map((v): [string, string] => [v, v]);

    syncSelectOptions(
      this.selects.subject!,
      [['', '全部学科'], ...pairs(distinct([...settings.subjects, ...all.map((m) => m.subject)]))],
      this.filter.subject,
    );
    syncSelectOptions(
      this.selects.grade!,
      [['', '全部年级'], ...pairs(distinct([...settings.grades, ...all.map((m) => m.grade)]))],
      this.filter.grade,
    );
    const types = QUESTION_TYPES.map((type) => type.label);
    syncSelectOptions(
      this.selects.qtype!,
      [
        ['', '全部题型'],
        ...pairs([
          ...types,
          ...distinct(all.map((m) => m.qtype)).filter((t) => !types.includes(t)),
        ]),
      ],
      this.filter.qtype,
    );

    const exams = distinct([
      ...this.mneme.exams.scoped().map((e) => e.name),
      ...all.map((m) => m.exam),
    ]);
    const examEl = this.selects.exam!;
    examEl.toggleClass('mneme-hidden', !exams.length);
    syncSelectOptions(examEl, [['', '全部考试'], ...pairs(exams)], this.filter.exam);

    syncSelectOptions(
      this.selects.reason!,
      [
        ['', '全部错因'],
        ...pairs(distinct([...settings.reasons, ...all.flatMap((m) => m.reasons)])),
      ],
      this.filter.reason,
    );
    syncSelectOptions(
      this.selects.status!,
      [['', '全部状态'], ...Object.entries(STATUS_LABELS)],
      this.filter.status,
    );

    this.sortSelect.value = this.sort;
    if (document.activeElement !== this.searchInput) {
      this.searchInput.value = this.filter.search;
    }
    this.dueCheckbox.checked = this.filter.dueOnly;
    this.updateFilterToggleLabel();
  }

  /** Shows removable pills for every active filter plus a one-click reset button. */
  private renderActiveFilters(): void {
    const host = this.activeFiltersEl;
    host.empty();
    const active = hasActiveFilter(this.filter);
    host.toggle(this.all.length > 0 && active);
    if (!active) return;

    const pill = (label: string, onRemove: () => void) => {
      const btn = host.createEl('button', {
        cls: 'mneme-chip mneme-active-pill',
        text: `${label} ×`,
        attr: { title: '点击取消此筛选' },
      });
      btn.addEventListener('click', () => {
        onRemove();
        this.syncFilters();
        this.renderStats();
        this.renderActiveFilters();
        this.refreshList();
      });
    };

    const f = this.filter;
    if (f.subject)
      pill(`学科：${f.subject}`, () => (this.filter = { ...this.filter, subject: '' }));
    if (f.grade) pill(`年级：${f.grade}`, () => (this.filter = { ...this.filter, grade: '' }));
    if (f.qtype) pill(`题型：${f.qtype}`, () => (this.filter = { ...this.filter, qtype: '' }));
    if (f.exam) pill(`考试：${f.exam}`, () => (this.filter = { ...this.filter, exam: '' }));
    if (f.reason) pill(`错因：${f.reason}`, () => (this.filter = { ...this.filter, reason: '' }));
    if (f.status) {
      pill(
        `状态：${STATUS_LABELS[f.status]}`,
        () => (this.filter = { ...this.filter, status: '' }),
      );
    }
    if (f.knowledge) {
      pill(`知识点：${f.knowledge}`, () => (this.filter = { ...this.filter, knowledge: '' }));
    }
    if (f.dueOnly) pill('只看待复习', () => (this.filter = { ...this.filter, dueOnly: false }));
    if (f.search.trim()) {
      pill(`搜索：${f.search.trim()}`, () => {
        this.filter = { ...this.filter, search: '' };
        this.searchInput.value = '';
      });
    }

    createButton(
      host,
      '清空筛选',
      () => {
        this.filter = { ...EMPTY_FILTER };
        this.searchInput.value = '';
        this.syncFilters();
        this.renderStats();
        this.renderActiveFilters();
        this.refreshList();
      },
      'mneme-clear-filters',
    );
  }

  /** The day's task, first thing on the page: how many are due, and one button to start. */
  private renderToday(): void {
    const el = this.todayEl;
    el.empty();
    el.toggle(this.all.length > 0);
    const day = today();
    const due = this.all.filter((m) => isDue(m, day));
    const text = el.createDiv('mneme-today-text');
    if (!due.length) {
      text.createDiv({ cls: 'mneme-today-title', text: '今天的复习都完成了' });
      return;
    }
    const queue = dueQueue(due, day, this.mneme.settings.dailyLimit);
    text.createDiv({ cls: 'mneme-today-title', text: `今天要复习 ${due.length} 题` });
    if (queue.length < due.length) {
      text.createDiv({
        cls: 'mneme-hint',
        text: `这一轮先做最久没复习的 ${queue.length} 题`,
      });
    }
    createButton(
      el,
      '开始复习',
      () => this.mneme.startReview(queue, () => this.refresh()),
      'mod-cta',
    );
  }

  private renderToolbar(): void {
    this.renderToday();
    const bar = this.toolbarEl;
    bar.empty();
    const main = bar.createDiv('mneme-toolbar-row');
    // Secondary actions fold into 更多… when the pane is narrow, e.g. on a phone; see styles.css.
    const actions: { label: string; run: () => void; secondary?: boolean }[] = [
      { label: '新建错题', run: () => new AddMistakeModal(this.mneme).open() },
      { label: '批量录入', run: () => new BatchCaptureModal(this.mneme).open(), secondary: true },
      { label: '新建考试', run: () => new ExamModal(this.mneme).open(), secondary: true },
      { label: '学情报告', run: () => void this.mneme.openReport(), secondary: true },
      {
        label: '智能组卷',
        secondary: true,
        run: () =>
          new AutoPickModal(this.mneme, this.all, (picked) =>
            new PaperModal(this.mneme, picked).open(),
          ).open(),
      },
      this.all.some((m) => m.sample)
        ? {
            label: '删除示例数据',
            secondary: true,
            run: () =>
              void this.mneme.samples.remove().then((count) => {
                new Notice(`已删除 ${count} 条示例笔记`);
              }),
          }
        : {
            label: '生成示例数据',
            secondary: true,
            run: () => void createSamples(this.mneme),
          },
    ];
    for (const action of actions) {
      createButton(main, action.label, action.run, action.secondary ? 'mneme-secondary' : '');
    }
    const more = createButton(
      main,
      '更多…',
      () => {
        const menu = new Menu();
        for (const action of actions.filter((a) => a.secondary)) {
          menu.addItem((item) => item.setTitle(action.label).onClick(action.run));
        }
        const rect = more.getBoundingClientRect();
        menu.showAtPosition({ x: rect.left, y: rect.bottom });
      },
      'mneme-more-actions',
    );
    const allVisibleSelected =
      this.visible.length > 0 && this.visible.every((m) => this.selected.has(m.path));
    createButton(
      main,
      allVisibleSelected ? '取消全选' : `全选当前（${this.visible.length}）`,
      () => {
        for (const m of this.visible) {
          if (allVisibleSelected) this.selected.delete(m.path);
          else this.selected.add(m.path);
        }
        this.renderToolbar();
        this.renderList();
      },
    );

    if (!this.selected.size) return;
    // The selection bar: everything that acts on the chosen mistakes.
    const selection = bar.createDiv('mneme-selection-bar');
    selection.createSpan({ cls: 'mneme-selection-count', text: `已选 ${this.selected.size} 题` });
    createButton(
      selection,
      '组卷打印',
      () => new PaperModal(this.mneme, this.selectedMistakes()).open(),
      'mod-cta',
    );
    createButton(selection, '复习', () =>
      this.mneme.startReview(this.selectedMistakes(), () => this.refresh()),
    );
    createButton(selection, '批量编辑', () =>
      new EditMistakeModal(this.mneme, this.selectedMistakes(), () => this.refresh()).open(),
    );
    for (const action of Object.values(BATCH_ACTIONS) as BatchAction[]) {
      createButton(selection, action.label, () => void this.runAction(action));
    }
    createButton(selection, '删除', () => void this.trashSelected(), 'mod-warning');
    createButton(selection, '清空选择', () => {
      this.selected.clear();
      this.renderToolbar();
      this.renderList();
    });
  }

  private async runAction(action: BatchAction): Promise<void> {
    const paths = [...this.selected];
    if (action.confirm && !(await confirmAction(this.mneme.app, action.label, action.confirm))) {
      return;
    }
    const count = await this.mneme.editor.run(paths, action);
    new Notice(`${action.label}：${count} 题`);
  }

  private async trashSelected(): Promise<void> {
    const paths = [...this.selected];
    const ok = await confirmAction(
      this.mneme.app,
      `删除 ${paths.length} 道错题`,
      '笔记将移到回收站，可从回收站恢复。题目图片不会删除。',
      '删除',
    );
    if (!ok) return;
    const { done, failed } = await this.mneme.editor.trash(paths);
    this.selected.clear();
    new Notice(
      failed.length
        ? `已删除 ${done} 题；${failed.length} 题被其他程序占用，未删除：${failed.join('、')}`
        : `已删除 ${done} 题`,
    );
    this.refresh();
  }

  private renderList(): void {
    const list = this.listEl;
    list.empty();
    if (!this.all.length) {
      this.renderWelcome(list);
      return;
    }
    if (!this.visible.length) {
      const empty = list.createDiv('mneme-empty');
      empty.createDiv({ text: '没有符合条件的错题，试试调整筛选。' });
      if (hasActiveFilter(this.filter)) {
        createButton(empty, '清空全部筛选', () => {
          this.applyFilter({});
        });
      }
      return;
    }
    const day = today();
    const similarIndex = this.mneme.repository.similarIndex();
    for (const m of this.visible.slice(0, this.shown)) this.renderRow(list, m, day, similarIndex);
    const rest = this.visible.length - this.shown;
    if (rest > 0) {
      createButton(
        list,
        `加载更多（还有 ${rest} 题）`,
        () => {
          this.shown += PAGE;
          this.renderList();
        },
        'mneme-more',
      );
    }
  }

  /** The first screen of an empty book: what to do, in three steps. */
  private renderWelcome(list: HTMLElement): void {
    const box = list.createDiv('mneme-welcome');
    box.createEl('h3', { text: '欢迎使用错题库' });
    const steps = box.createEl('ol');
    steps.createEl('li', {
      text: '录入：拍照或输入错题，标上学科、知识点和错因；考完试用“批量录入”一次导入多张照片。',
    });
    steps.createEl('li', {
      text: '复习：每天按提醒复习到期的错题，先作答再看答案，按掌握程度自动安排下次复习。',
    });
    steps.createEl('li', {
      text: '组卷：勾选错题或用“智能组卷”，预览后打印成练习卷，做完勾选批改结果回填。',
    });
    const actions = box.createDiv('mneme-toolbar-row');
    createButton(actions, '新建错题', () => new AddMistakeModal(this.mneme).open(), 'mod-cta');
    createButton(actions, '批量录入', () => new BatchCaptureModal(this.mneme).open());
    createButton(actions, '生成示例数据先体验', () => void createSamples(this.mneme));
    box.createDiv({
      cls: 'mneme-hint',
      text: '示例数据可随时用命令“删除示例数据”移除，不影响你自己的错题。',
    });
  }

  private renderRow(list: HTMLElement, m: Mistake, day: string, similarIndex: SimilarIndex): void {
    const row = list.createDiv('mneme-row');
    const box = row.createEl('input', { type: 'checkbox' });
    const sync = () => {
      box.checked = this.selected.has(m.path);
      row.toggleClass('is-selected', box.checked);
    };
    const toggleSelect = (checked: boolean) => {
      if (checked) this.selected.add(m.path);
      else this.selected.delete(m.path);
      sync();
      this.renderToolbar();
    };
    sync();
    box.addEventListener('change', () => toggleSelect(box.checked));
    // Clicking blank space on a row toggles selection without disturbing links or text selection.
    row.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.closest('a, button, input, label') || window.getSelection()?.toString()) return;
      toggleSelect(!this.selected.has(m.path));
    });

    const main = row.createDiv('mneme-row-main');
    main
      .createEl('a', { cls: 'mneme-row-title', text: m.title })
      .addEventListener('click', () => void this.app.workspace.openLinkText(m.path, '', false));
    const tags = main.createDiv('mneme-row-tags');
    // A chapter and a knowledge point often share a name; show it once.
    for (const text of new Set([m.subject, m.grade, m.qtype, m.chapter, ...m.knowledge])) {
      if (text) tags.createSpan({ cls: 'mneme-tag', text });
    }
    for (const reason of m.reasons)
      tags.createSpan({ cls: 'mneme-tag mneme-reason', text: reason });

    const side = row.createDiv('mneme-row-side');
    side.createSpan({
      cls: `mneme-status mneme-status-${m.status}`,
      text: STATUS_LABELS[m.status],
    });
    side.createSpan({ text: '★'.repeat(Math.min(5, Math.max(1, m.difficulty))) });
    if (m.status !== 'mastered') {
      side.createSpan({ text: isDue(m, day) ? '今天复习' : `下次 ${m.nextReview}` });
    }
    const links = side.createDiv('mneme-row-links');
    links
      .createEl('a', { text: '复习' })
      .addEventListener('click', () => this.mneme.startReview([m], () => this.refresh()));
    links
      .createEl('a', { text: '编辑' })
      .addEventListener('click', () =>
        new EditMistakeModal(this.mneme, [m], () => this.refresh()).open(),
      );
    const similar = similarIndex.find(m);
    if (similar.length) {
      links
        .createEl('a', {
          text: `举一反三 ${similar.length}`,
          attr: { title: '选中这道题和它的相似题' },
        })
        .addEventListener('click', () => {
          for (const s of [m, ...similar]) this.selected.add(s.path);
          this.renderToolbar();
          this.renderList();
        });
    }
  }
}
