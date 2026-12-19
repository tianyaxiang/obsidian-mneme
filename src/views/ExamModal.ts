import { Modal, Notice, Setting } from 'obsidian';
import type { NewExam } from '../core/exam';
import type { Mneme } from '../mneme';
import { today } from '../services/mistakeRepository';

const toScore = (text: string) => {
  const value = Number(text.trim());
  return text.trim() && Number.isFinite(value) && value >= 0 ? value : null;
};

/** Records an exam; its note's card then offers to enter the exam's mistakes. */
export class ExamModal extends Modal {
  private input: NewExam;

  constructor(private mneme: Mneme) {
    super(mneme.app);
    const { settings } = mneme;
    this.input = {
      name: '',
      student: settings.currentStudent,
      subject: settings.subjects[0] ?? '',
      date: today(),
      score: null,
      fullScore: 100,
    };
  }

  onOpen(): void {
    const { contentEl } = this;
    const { settings } = this.mneme;
    const input = this.input;
    this.setTitle('新建考试');
    new Setting(contentEl).setName('考试名称').addText((t) => {
      t.setPlaceholder('如：期中考试 数学').onChange((v) => (input.name = v.trim()));
      window.setTimeout(() => t.inputEl.focus(), 0);
    });
    if (settings.students.length) {
      new Setting(contentEl).setName('学生').addDropdown((d) => {
        for (const s of settings.students) d.addOption(s, s);
        d.setValue(input.student).onChange((v) => (input.student = v));
      });
    }
    new Setting(contentEl).setName('学科').addDropdown((d) => {
      for (const s of settings.subjects) d.addOption(s, s);
      d.setValue(input.subject).onChange((v) => (input.subject = v));
    });
    new Setting(contentEl).setName('日期').addText((t) => {
      t.inputEl.type = 'date';
      t.setValue(input.date).onChange((v) => (input.date = v || today()));
    });
    new Setting(contentEl)
      .setName('得分 / 满分')
      .addText((t) => {
        t.inputEl.type = 'number';
        t.setPlaceholder('得分').onChange((v) => (input.score = toScore(v)));
      })
      .addText((t) => {
        t.inputEl.type = 'number';
        t.setValue(String(input.fullScore)).onChange((v) => (input.fullScore = toScore(v)));
      });
    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText('创建')
        .setCta()
        .onClick(() => void this.create()),
    );
  }

  private async create(): Promise<void> {
    const input = this.input;
    if (!input.name) {
      new Notice('请填写考试名称');
      return;
    }
    try {
      const file = await this.mneme.exams.create(input);
      this.close();
      await this.app.workspace.getLeaf(false).openFile(file);
      new Notice('考试已创建，可在卡片中录入本次错题');
    } catch (error) {
      new Notice(`创建失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
