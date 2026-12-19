import { Modal, Notice, Setting, type TFile } from 'obsidian';
import type { NewMistake } from '../core/note';
import type { Mneme } from '../mneme';
import { attachImageInput } from './imageInput';
import { defaultMeta, renderMetadataForm } from './metadataForm';
import { bindModEnter } from './ui';

/** Records a new mistake. Images pasted, dropped or picked are saved at once and embedded. */
export class AddMistakeModal extends Modal {
  private input: NewMistake;
  /** Images saved by this dialog; trashed again if it closes without creating the note. */
  private images = new Set<TFile>();
  private created = false;
  private submitting = false;

  constructor(
    private mneme: Mneme,
    question = '',
  ) {
    super(mneme.app);
    this.input = {
      ...defaultMeta(mneme.settings, mneme.lastInputMeta),
      question,
      wrong: '',
      answer: '',
      analysis: '',
    };
  }

  onOpen(): void {
    const { contentEl } = this;
    const { settings } = this.mneme;
    this.setTitle('新建错题');
    contentEl.addClass('mneme-add');
    bindModEnter(contentEl, () => void this.submit());

    renderMetadataForm(contentEl, this.input, settings, {
      exams: this.mneme.exams.scoped().map((e) => e.name),
      suggestions: this.mneme.repository.suggestions(),
    });

    this.area('题目', 'question', '题干文字，可粘贴或拖入题目照片');
    this.area('我的错解', 'wrong');
    this.area('正确答案', 'answer');
    this.area('解析', 'analysis');

    const footer = new Setting(contentEl).setDesc('提示：按 Ctrl/Cmd+Enter 快速创建');
    footer.addButton((b) =>
      b
        .setButtonText('创建并打开')
        .setCta()
        .onClick(() => void this.submit()),
    );
  }

  private area(name: string, key: 'question' | 'wrong' | 'answer' | 'analysis', placeholder = '') {
    const setting = new Setting(this.contentEl).setName(name);
    setting.addTextArea((t) => {
      t.setPlaceholder(placeholder)
        .setValue(this.input[key])
        .onChange((v) => (this.input[key] = v));
      t.inputEl.rows = key === 'question' ? 5 : 3;
      attachImageInput(setting.controlEl, t.inputEl, {
        attachments: this.mneme.attachments,
        notePath: () =>
          `${this.mneme.repository.folderFor(this.input.subject, this.input.student)}/错题.md`,
        onSaved: (file) => this.images.add(file),
        onRemoved: (file) => this.images.delete(file),
        onChange: (value) => (this.input[key] = value),
      });
    });
    setting.settingEl.addClass('mneme-area');
  }

  private async submit(): Promise<void> {
    if (this.submitting) return;
    this.submitting = true;
    try {
      const file = await this.mneme.repository.create(this.input);
      this.mneme.rememberInputMeta(this.input);
      this.created = true;
      this.close();
      await this.app.workspace.getLeaf(false).openFile(file);
      new Notice('错题已创建');
    } catch (error) {
      new Notice(`创建失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.submitting = false;
    }
  }

  onClose(): void {
    if (!this.created) for (const image of this.images) void this.mneme.attachments.remove(image);
    this.contentEl.empty();
  }
}
