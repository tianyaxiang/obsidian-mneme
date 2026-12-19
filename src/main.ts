import { debounce, Notice, Platform, Plugin } from 'obsidian';
import { COMMANDS } from './commands';
import { CARD_LANGUAGE } from './core/card';
import type { MistakeFilter } from './core/filter';
import type { MistakeMeta } from './core/metadata';
import type { Mistake } from './core/model';
import { dueQueue } from './core/review';
import { MNEME_ICON, registerIcon } from './icon';
import type { Mneme } from './mneme';
import { AttachmentService } from './services/attachmentService';
import { ExamRepository } from './services/examRepository';
import { GradingService } from './services/gradingService';
import { MistakeEditor } from './services/mistakeEditor';
import { MistakeRepository, today } from './services/mistakeRepository';
import { PaperService } from './services/paperService';
import { ReportService } from './services/reportService';
import { ReviewService } from './services/reviewService';
import { SampleDataService } from './services/sampleData';
import { VaultFiles } from './services/vaultFiles';
import { normalizeSettings, type MnemeSettings } from './settings';
import { MnemeSettingTab } from './settingTab';
import { LibraryView, VIEW_TYPE_LIBRARY } from './views/LibraryView';
import { ReportView, VIEW_TYPE_REPORT } from './views/ReportView';
import { ReviewModal } from './views/ReviewModal';
import { DueStatus } from './views/statusBar';
import { renderNoteCard } from './views/cards';

/** Wires the services, views and commands together; holds no logic of its own. */
export default class MnemePlugin extends Plugin implements Mneme {
  settings!: MnemeSettings;
  repository!: MistakeRepository;
  editor!: MistakeEditor;
  exams!: ExamRepository;
  reviews!: ReviewService;
  attachments!: AttachmentService;
  papers!: PaperService;
  grading!: GradingService;
  reports!: ReportService;
  samples!: SampleDataService;
  lastInputMeta: Partial<MistakeMeta> = {};
  private dueStatus: DueStatus | null = null;
  private listeners = new Set<() => void>();
  private lastDay = today();

  async onload(): Promise<void> {
    this.settings = normalizeSettings(await this.loadData());
    const files = new VaultFiles(this.app);
    const scope = () => ({
      students: this.settings.students,
      current: this.settings.currentStudent,
    });
    this.repository = new MistakeRepository(this.app, files, () => this.settings.folder, scope);
    this.exams = new ExamRepository(this.app, files, () => this.settings.folder, scope);
    this.editor = new MistakeEditor(this.app, this.repository);
    this.reviews = new ReviewService(this.app, this.repository, () => this.settings.intervals);
    this.attachments = new AttachmentService(this.app, files);
    this.papers = new PaperService(this.repository, files, () => this.settings.paperFolder);
    this.grading = new GradingService(this.app, this.repository, this.reviews);
    this.reports = new ReportService(
      this.repository,
      files,
      () => this.settings.folder,
      () => this.settings.currentStudent,
    );

    this.samples = new SampleDataService(
      this.app,
      this.repository,
      this.exams,
      () => this.settings.currentStudent,
    );
    registerIcon();
    this.registerView(VIEW_TYPE_LIBRARY, (leaf) => new LibraryView(leaf, this));
    this.registerView(VIEW_TYPE_REPORT, (leaf) => new ReportView(leaf, this));
    this.registerMarkdownCodeBlockProcessor(CARD_LANGUAGE, (_source, el, ctx) =>
      renderNoteCard(this, el, ctx),
    );
    this.addRibbonIcon(MNEME_ICON, '打开错题库', () => void this.openLibrary());
    for (const command of COMMANDS) this.addCommand(command(this));
    this.addSettingTab(new MnemeSettingTab(this, this));

    // The index first: views redrawn on the same events read from it.
    this.repository.watch(this);
    this.exams.watch(this);
    // Writing in an unrelated note must not redraw the book: only changes to the indexes count.
    let seen = '';
    const refresh = debounce(
      () => {
        const version = `${this.repository.version}/${this.exams.version}`;
        if (version === seen) return;
        seen = version;
        this.refreshViews();
      },
      500,
      true,
    );
    this.registerEvent(this.app.metadataCache.on('changed', refresh));
    this.registerEvent(this.app.metadataCache.on('resolved', refresh));
    this.registerEvent(this.app.vault.on('delete', refresh));
    this.registerEvent(this.app.vault.on('rename', refresh));

    // The status bar exists on desktop only; the count is read once the vault is indexed.
    if (!Platform.isMobile) this.dueStatus = new DueStatus(this.addStatusBarItem(), this);
    this.app.workspace.onLayoutReady(() => this.dueStatus?.update());
    // A new day makes more mistakes due without any note changing: refresh all open views on rollover.
    this.registerInterval(
      window.setInterval(
        () => {
          const current = today();
          if (current !== this.lastDay) {
            this.lastDay = current;
            this.refreshViews();
          } else {
            this.dueStatus?.update();
          }
        },
        30 * 60 * 1000,
      ),
    );
  }

  rememberInputMeta(meta: Partial<MistakeMeta>): void {
    this.lastInputMeta = {
      subject: meta.subject,
      grade: meta.grade,
      qtype: meta.qtype,
      chapter: meta.chapter,
      source: meta.source,
      exam: meta.exam,
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async switchStudent(student: string): Promise<void> {
    if (!this.settings.students.includes(student)) return;
    this.settings.currentStudent = student;
    await this.saveSettings();
    this.refreshViews();
  }

  async openLibrary(filter?: Partial<MistakeFilter>): Promise<void> {
    const leaf = await this.openView(VIEW_TYPE_LIBRARY);
    if (filter && leaf.view instanceof LibraryView) {
      leaf.view.applyFilter(filter);
    }
  }

  async openReport(): Promise<void> {
    await this.openView(VIEW_TYPE_REPORT);
  }

  startReview(mistakes?: Mistake[], onDone?: () => void): void {
    const queue = mistakes ?? dueQueue(this.repository.scoped(), today(), this.settings.dailyLimit);
    if (!queue.length) {
      new Notice('今天没有待复习的错题');
      return;
    }
    new ReviewModal(this, queue, () => {
      onDone?.();
      this.refreshViews();
    }).open();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async openView(type: string) {
    const existing = this.app.workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? this.app.workspace.getLeaf('tab');
    if (!existing) await leaf.setViewState({ type, active: true });
    await this.app.workspace.revealLeaf(leaf);
    return leaf;
  }

  refreshViews(): void {
    for (const type of [VIEW_TYPE_LIBRARY, VIEW_TYPE_REPORT]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        if (leaf.view instanceof LibraryView || leaf.view instanceof ReportView)
          leaf.view.refresh();
      }
    }
    this.dueStatus?.update();
    for (const listener of this.listeners) listener();
  }
}
