import { Modal, Notice, Setting } from 'obsidian';
import {
  DEFAULT_PICK,
  PICK_STRATEGIES,
  pickMistakes,
  type PickRule,
  type PickStrategyKey,
} from '../core/autoPick';
import { distinct } from '../core/filter';
import type { Mistake } from '../core/model';
import { QUESTION_TYPES } from '../core/questionTypes';
import type { Mneme } from '../mneme';
import { today } from '../services/mistakeRepository';
import { addSliderWithValue } from './ui';

/** 智能组卷: picks questions by rules, then hands them to the paper dialog. */
export class AutoPickModal extends Modal {
  private rule: PickRule = { ...DEFAULT_PICK };
  private countEl: HTMLElement | null = null;

  constructor(
    private mneme: Mneme,
    private all: Mistake[],
    private onPicked: (picked: Mistake[]) => void,
  ) {
    super(mneme.app);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle('智能组卷');
    const r = this.rule;
    const values = (list: string[]) => distinct(list);

    const dropdown = (
      name: string,
      key: 'subject' | 'grade' | 'qtype' | 'knowledge',
      options: string[],
      all: string,
    ) =>
      new Setting(contentEl).setName(name).addDropdown((d) => {
        d.addOption('', all);
        for (const o of options) d.addOption(o, o);
        d.setValue(r[key]).onChange((v) => {
          r[key] = v;
          this.updateCount();
        });
      });
    dropdown('学科', 'subject', values(this.all.map((m) => m.subject)), '全部学科');
    dropdown('年级', 'grade', values(this.all.map((m) => m.grade)), '全部年级');
    dropdown(
      '题型',
      'qtype',
      QUESTION_TYPES.map((t) => t.label),
      '全部题型',
    );
    dropdown('知识点', 'knowledge', values(this.all.flatMap((m) => m.knowledge)), '全部知识点');

    new Setting(contentEl).setName('出题策略').addDropdown((d) => {
      for (const [key, strategy] of Object.entries(PICK_STRATEGIES))
        d.addOption(key, strategy.label);
      d.setValue(r.strategy).onChange((v) => {
        r.strategy = v as PickStrategyKey;
        this.updateCount();
      });
    });
    addSliderWithValue(new Setting(contentEl).setName('题目数量'), {
      min: 1,
      max: 50,
      step: 1,
      value: r.count,
      format: (v) => `${v} 题`,
      onChange: (v) => {
        r.count = v;
        this.updateCount();
      },
    });
    new Setting(contentEl).setName('包含已掌握的题').addToggle((t) =>
      t.setValue(r.includeMastered).onChange((v) => {
        r.includeMastered = v;
        this.updateCount();
      }),
    );

    const footer = new Setting(contentEl);
    this.countEl = footer.nameEl;
    footer.addButton((b) =>
      b
        .setButtonText('下一步：组卷设置')
        .setCta()
        .onClick(() => {
          const picked = this.pick();
          if (!picked.length) {
            new Notice('没有符合条件的错题');
            return;
          }
          this.close();
          this.onPicked(picked);
        }),
    );
    this.updateCount();
  }

  private pick(): Mistake[] {
    return pickMistakes(this.all, this.rule, today());
  }

  private updateCount(): void {
    this.countEl?.setText(`将选出 ${this.pick().length} 题`);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
