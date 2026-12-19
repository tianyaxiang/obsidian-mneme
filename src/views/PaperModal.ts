import { debounce, Modal, Notice, Platform, Setting } from 'obsidian';
import { ANSWER_LAYOUTS } from '../core/answerLayouts';
import type { Mistake } from '../core/model';
import { previewPart, type AnswerPlacement, type PaperOptions } from '../core/paper';
import type { Mneme } from '../mneme';
import type { Paper } from '../services/paperService';
import { printFrame, printPaper, renderPaper } from '../services/printer';
import { addSliderWithValue, createButton } from './ui';

/** Width of an A4 sheet in CSS pixels (210mm at 96dpi). */
const A4_WIDTH = 794;

/** Questions drawn in the preview; more would make every change slow. */
const PREVIEW_LIMIT = 50;

type BooleanOption = {
  [K in keyof PaperOptions]-?: PaperOptions[K] extends boolean ? K : never;
}[keyof PaperOptions];

interface PaperPreset {
  label: string;
  desc: string;
  patch: Partial<PaperOptions>;
}

const PRESETS: PaperPreset[] = [
  {
    label: '标准测验卷',
    desc: '单栏，卷末另起一页附答案解析，带姓名栏',
    patch: {
      answers: 'end',
      includeAnalysis: true,
      spaceByType: true,
      studentLine: true,
      correctionBox: false,
      columns: 1,
    },
  },
  {
    label: '双栏省纸卷',
    desc: '双栏排版省纸，卷末附答案',
    patch: {
      answers: 'end',
      includeAnalysis: true,
      spaceByType: true,
      studentLine: true,
      columns: 2,
    },
  },
  {
    label: '复习错题本',
    desc: '每题附我的错解、答案、解析与反思',
    patch: {
      answers: 'notebook',
      includeAnalysis: true,
      studentLine: false,
      correctionBox: false,
      columns: 1,
    },
  },
  {
    label: '纯题空白练',
    desc: '不附答案，按题型留白重做',
    patch: {
      answers: 'none',
      includeAnalysis: false,
      spaceByType: true,
      studentLine: true,
      columns: 1,
    },
  },
];

/**
 * Paper options beside a live print preview. The paper shown is the one saved and printed, so a
 * shuffled order does not change between preview and printout.
 */
export class PaperModal extends Modal {
  private options: PaperOptions;
  private form!: HTMLElement;
  private frame!: HTMLIFrameElement;
  private status!: HTMLElement;
  private paper: Paper | null = null;
  /** The preview shows only the start of the paper. */
  private partial = false;
  /** Ignores previews that finish after a newer one started. */
  private version = 0;
  private refresh = debounce(() => void this.preview(), 300, true);

  private analysisSetting: Setting | null = null;
  private spaceControl: { setDisabled: (disabled: boolean) => void } | null = null;

  constructor(
    private mneme: Mneme,
    private mistakes: Mistake[],
  ) {
    super(mneme.app);
    this.options = { ...mneme.settings.paper, studentName: mneme.settings.currentStudent };
  }

  onOpen(): void {
    this.setTitle(`组卷打印（${this.mistakes.length} 题）`);
    this.modalEl.addClass('mneme-paper-modal');
    const layout = this.contentEl.createDiv('mneme-paper-layout');
    this.form = layout.createDiv('mneme-paper-form');
    const side = layout.createDiv('mneme-paper-preview');
    this.status = side.createDiv({ cls: 'mneme-preview-status', text: '正在生成预览…' });
    this.frame = side.createEl('iframe', { cls: 'mneme-preview-frame' });

    this.renderForm();
    this.contentEl.win.addEventListener('resize', this.fit);
    void this.preview();
  }

  private renderForm(): void {
    const o = this.options;
    const form = this.form;
    form.empty();

    const presetsBar = form.createDiv('mneme-presets');
    presetsBar.createSpan({ cls: 'mneme-presets-label', text: '常用方案：' });
    for (const preset of PRESETS) {
      const btn = createButton(
        presetsBar,
        preset.label,
        () => {
          Object.assign(this.options, preset.patch);
          this.renderForm();
          this.refresh();
        },
        'mneme-chip',
      );
      btn.setAttr('title', preset.desc);
    }

    new Setting(form).setName('试卷标题').addText((t) =>
      t.setValue(o.title).onChange((v) => {
        o.title = v.trim();
        this.refresh();
      }),
    );
    new Setting(form).setName('答案').addDropdown((d) => {
      for (const [key, layout] of Object.entries(ANSWER_LAYOUTS)) d.addOption(key, layout.label);
      d.setValue(o.answers).onChange((v) => {
        o.answers = v as AnswerPlacement;
        this.syncDependencies();
        this.refresh();
      });
    });
    this.analysisSetting = this.toggle('答案附带解析', 'includeAnalysis');
    this.toggle('按题型自动留白', 'spaceByType', '选择、判断题不留白，解答、写作题多留', () =>
      this.syncDependencies(),
    );
    const spaceSetting = new Setting(form)
      .setName('作答留白')
      .setDesc('关闭“按题型自动留白”时，每题下方留出的空行数');
    this.spaceControl = addSliderWithValue(spaceSetting, {
      min: 0,
      max: 15,
      step: 1,
      value: o.answerSpace,
      format: (v) => `${v} 行`,
      onChange: (v) => {
        o.answerSpace = v;
        this.refresh();
      },
    });
    this.toggle('姓名、班级、得分栏', 'studentLine');
    this.toggle('按学科分组', 'groupBySubject');
    this.toggle('按题型分组', 'groupByType', '按单选、多选、填空、解答等考试顺序排列');
    this.toggle('打乱题目顺序', 'shuffle');
    this.toggle('显示题目来源', 'showSource');
    this.toggle('封面与目录', 'cover', '第一页列出各学科题数、主要错因和题目目录');
    this.toggle('订正栏', 'correctionBox', '每题下方留一个方框，用来写订正');
    addSliderWithValue(new Setting(form).setName('举一反三').setDesc('每道题后追加的相似题数量'), {
      min: 0,
      max: 3,
      step: 1,
      value: o.variants,
      format: (v) => (v ? `+${v} 题` : '不追加'),
      onChange: (v) => {
        o.variants = v;
        this.refresh();
      },
    });
    new Setting(form).setName('打印版式').addDropdown((d) =>
      d
        .addOption('1', '单栏')
        .addOption('2', '双栏（省纸，类似试卷）')
        .setValue(String(o.columns))
        .onChange((v) => {
          o.columns = v === '2' ? 2 : 1;
          this.refresh();
        }),
    );

    this.syncDependencies();

    const buttons = new Setting(form);
    buttons.settingEl.addClass('mneme-paper-buttons');
    buttons.addButton((b) => b.setButtonText('重新生成').onClick(() => void this.preview()));
    buttons.addButton((b) => b.setButtonText('保存为笔记').onClick(() => void this.run(false)));
    if (Platform.isDesktopApp) {
      buttons.addButton((b) =>
        b
          .setButtonText('打印')
          .setCta()
          .onClick(() => void this.run(true)),
      );
    }
  }

  private syncDependencies(): void {
    const noAnswers = this.options.answers === 'none';
    if (this.analysisSetting) {
      this.analysisSetting.setDisabled(noAnswers);
      this.analysisSetting.settingEl.toggleClass('is-disabled', noAnswers);
    }
    this.spaceControl?.setDisabled(this.options.spaceByType);
  }

  private toggle(name: string, key: BooleanOption, desc = '', afterChange?: () => void): Setting {
    return new Setting(this.form)
      .setName(name)
      .setDesc(desc)
      .addToggle((t) =>
        t.setValue(this.options[key]).onChange((v) => {
          this.options[key] = v;
          afterChange?.();
          this.refresh();
        }),
      );
  }

  private async preview(): Promise<void> {
    const version = ++this.version;
    this.status.setText('正在生成预览…');
    this.status.show();
    try {
      const paper = await this.mneme.papers.compose(this.mistakes, this.options);
      if (version !== this.version) return;
      // A big paper would take minutes to draw on every change: preview its start only.
      const part = previewPart(paper.markdown, PREVIEW_LIMIT);
      await renderPaper(this.app, this.frame, part.markdown, this.sourcePath(), {
        title: paper.title,
        columns: this.options.columns,
      });
      if (version !== this.version) return;
      this.paper = paper;
      this.partial = part.total > PREVIEW_LIMIT;
      // Plain DOM: the frame's elements lack Obsidian's helpers such as addClass().
      this.frame.contentDocument?.body.classList.add('mneme-preview');
      this.fit();
      this.status.hide();
    } catch (error) {
      if (version === this.version) {
        this.status.setText(`预览失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  /** Scales the A4 sheet to the width of the preview pane. */
  private fit = () => {
    const body = this.frame?.contentDocument?.body;
    if (!body) return;
    const scale = Math.min(1, (this.frame.clientWidth - 24) / A4_WIDTH);
    body.style.setProperty('zoom', String(scale));
  };

  /** Where links in the paper resolve from: its folder, as if it were saved. */
  private sourcePath(): string {
    return `${this.mneme.settings.paperFolder}/预览.md`;
  }

  private async run(print: boolean): Promise<void> {
    try {
      // Waits for a preview still in progress, so what is saved is what was last shown.
      if (!this.paper || this.status.isShown()) await this.preview();
      const paper = this.paper;
      if (!paper) return;
      // The last options become the defaults for the next paper.
      this.mneme.settings.paper = { ...this.options };
      await this.mneme.saveSettings();
      const file = await this.mneme.papers.save(paper);
      if (print && this.partial) {
        // The preview holds only the start, so the whole paper is drawn again for printing.
        this.close();
        new Notice('正在准备打印，题目较多时需要等待一会儿…');
        await printPaper(this.app, paper.markdown, file.path, {
          title: paper.title,
          columns: this.options.columns,
        });
      } else if (print) {
        printFrame(this.frame);
        this.close();
      } else {
        this.close();
        await this.app.workspace.getLeaf(true).openFile(file);
        new Notice('试卷已保存，可用“导出为 PDF”打印');
      }
    } catch (error) {
      new Notice(`组卷失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  onClose(): void {
    this.version++;
    this.contentEl.win.removeEventListener('resize', this.fit);
    this.contentEl.empty();
  }
}
