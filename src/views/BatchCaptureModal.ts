import { Modal, Notice, Setting } from 'obsidian';
import type { Exam } from '../core/exam';
import type { MistakeMeta } from '../core/metadata';
import type { Mneme } from '../mneme';
import { AttachmentService } from '../services/attachmentService';
import { defaultMeta, renderMetadataForm } from './metadataForm';
import { bindModEnter } from './ui';

/**
 * 批量录入: after an exam, photograph or screenshot every wrong question, pick, drop or paste the
 * photos here, set what they share once, and get one mistake note per photo. Answers are filled in
 * later in each note.
 */
export class BatchCaptureModal extends Modal {
  private meta: MistakeMeta;
  private photos: File[] = [];
  private list!: HTMLElement;
  private createButton: HTMLButtonElement | null = null;
  private onPaste = (event: ClipboardEvent) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.some((f) => AttachmentService.accepts(f))) return;
    event.preventDefault();
    this.add(files);
  };

  /** `exam`: the exam the photos come from; its subject and name fill the form, and each note links to it. */
  constructor(
    private mneme: Mneme,
    private exam: Exam | null = null,
  ) {
    super(mneme.app);
    this.meta = defaultMeta(mneme.settings, exam ? undefined : mneme.lastInputMeta);
    if (exam) {
      this.meta.subject = exam.subject || this.meta.subject;
      this.meta.student = exam.student || this.meta.student;
      this.meta.source = exam.name;
      this.meta.exam = exam.name;
    }
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(this.exam ? `录入错题：${this.exam.name}` : '批量录入错题');
    bindModEnter(contentEl, () => {
      if (this.photos.length) void this.create();
    });
    contentEl.createEl('p', {
      cls: 'mneme-hint',
      text: '每张照片生成一道错题，支持拖入、选择或直接 Ctrl/Cmd+V 粘贴截图。下面的信息会用于所有照片。',
    });

    const drop = contentEl.createDiv({ cls: 'mneme-drop', text: '拖入、粘贴截图，或' });
    const input = drop.createEl('input', {
      type: 'file',
      attr: { accept: 'image/*', multiple: '' },
    });
    input.hide();
    drop
      .createEl('button', { text: '选择照片', attr: { type: 'button' } })
      .addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      this.add(Array.from(input.files ?? []));
      input.value = '';
    });
    drop.addEventListener('dragover', (event) => {
      event.preventDefault();
      drop.addClass('is-over');
    });
    drop.addEventListener('dragleave', () => drop.removeClass('is-over'));
    drop.addEventListener('drop', (event) => {
      event.preventDefault();
      drop.removeClass('is-over');
      this.add(Array.from(event.dataTransfer?.files ?? []));
    });
    contentEl.win.addEventListener('paste', this.onPaste);
    this.list = contentEl.createDiv('mneme-thumbs mneme-capture-list');

    renderMetadataForm(contentEl, this.meta, this.mneme.settings, {
      exams: this.mneme.exams.scoped().map((e) => e.name),
      suggestions: this.mneme.repository.suggestions(),
      hideExam: !!this.exam,
    });
    new Setting(contentEl).addButton((b) => {
      this.createButton = b.buttonEl;
      b.setButtonText('生成错题')
        .setCta()
        .onClick(() => void this.create());
    });
    this.renderList();
  }

  private add(files: File[]): void {
    const accepted = files.filter((f) => AttachmentService.accepts(f));
    if (!accepted.length) return;
    this.photos.push(...accepted);
    this.renderList();
  }

  private renderList(): void {
    this.list.empty();
    this.photos.forEach((file, index) => {
      const item = this.list.createDiv('mneme-capture-item');
      const url = URL.createObjectURL(file);
      const img = item.createEl('img', { cls: 'mneme-thumb', attr: { src: url, alt: file.name } });
      img.addEventListener('load', () => URL.revokeObjectURL(url));
      item.createSpan({ cls: 'mneme-capture-index', text: String(index + 1) });
      item
        .createEl('button', {
          cls: 'mneme-capture-remove',
          text: '×',
          attr: { type: 'button', title: '移除此照片' },
        })
        .addEventListener('click', () => {
          this.photos.splice(index, 1);
          this.renderList();
        });
    });
    if (this.createButton) {
      this.createButton.disabled = !this.photos.length;
      this.createButton.setText(
        this.photos.length ? `生成 ${this.photos.length} 道错题` : '生成错题',
      );
    }
  }

  private async create(): Promise<void> {
    const { repository, attachments } = this.mneme;
    const notePath = `${repository.folderFor(this.meta.subject, this.meta.student)}/错题.md`;
    let done = 0;
    const button = this.createButton;
    if (button) button.disabled = true;
    try {
      for (const photo of this.photos) {
        button?.setText(`正在生成 ${done + 1} / ${this.photos.length}…`);
        const image = await attachments.save(photo, notePath);
        await repository.create({
          ...this.meta,
          exam: this.exam?.name ?? this.meta.exam,
          question: attachments.embed(image, notePath),
          wrong: '',
          answer: '',
          analysis: '',
        });
        done++;
      }
      this.mneme.rememberInputMeta(this.meta);
      new Notice(`已生成 ${done} 道错题`);
      this.close();
      await this.mneme.openLibrary();
    } catch (error) {
      new Notice(
        `生成到第 ${done + 1} 张时失败：${error instanceof Error ? error.message : String(error)}`,
      );
      // Those already made stay; the rest can be tried again.
      this.photos.splice(0, done);
      this.renderList();
    }
  }

  onClose(): void {
    this.contentEl.win.removeEventListener('paste', this.onPaste);
    this.contentEl.empty();
  }
}
