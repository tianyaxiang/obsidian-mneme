import { Modal, Notice, Setting } from 'obsidian';
import { metaOf, type MistakeMeta } from '../core/metadata';
import type { Mistake } from '../core/model';
import type { Mneme } from '../mneme';
import { emptyMeta, renderMetadataForm } from './metadataForm';
import { bindModEnter } from './ui';

/**
 * Edits the fields of one mistake, or of several at once. With several, empty fields stay as they
 * are and knowledge points and causes are added.
 */
export class EditMistakeModal extends Modal {
  private meta: MistakeMeta;

  constructor(
    private mneme: Mneme,
    private mistakes: Mistake[],
    private onDone: () => void = () => {},
  ) {
    super(mneme.app);
    this.meta = mistakes.length === 1 ? metaOf(mistakes[0]) : emptyMeta();
  }

  private get batch(): boolean {
    return this.mistakes.length > 1;
  }

  onOpen(): void {
    this.setTitle(this.batch ? `批量编辑（${this.mistakes.length} 题）` : '编辑错题');
    bindModEnter(this.contentEl, () => void this.save());
    renderMetadataForm(this.contentEl, this.meta, this.mneme.settings, {
      batch: this.batch,
      exams: this.mneme.exams.scoped().map((e) => e.name),
      suggestions: this.mneme.repository.suggestions(),
    });
    new Setting(this.contentEl).setDesc('按 Ctrl/Cmd+Enter 快速保存').addButton((b) =>
      b
        .setButtonText('保存')
        .setCta()
        .onClick(() => void this.save()),
    );
  }

  private async save(): Promise<void> {
    const paths = this.mistakes.map((m) => m.path);
    try {
      if (this.batch) {
        const count = await this.mneme.editor.patch(paths, this.meta);
        new Notice(`已更新 ${count} 题`);
      } else {
        await this.mneme.editor.edit(paths[0], this.meta);
        new Notice('错题信息已更新');
      }
      this.close();
      this.onDone();
    } catch (error) {
      new Notice(`保存失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
