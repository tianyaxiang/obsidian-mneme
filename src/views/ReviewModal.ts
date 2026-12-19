import { Component, MarkdownRenderer, Modal, Notice } from 'obsidian';
import type { Mistake } from '../core/model';
import { questionType } from '../core/questionTypes';
import type { ReviewGrade } from '../core/review';
import { formatDuration, nextReviewLabel, ReviewSession } from '../core/reviewSession';
import type { Mneme } from '../mneme';
import { today } from '../services/mistakeRepository';
import type { ReviewSnapshot } from '../services/reviewService';
import { EditMistakeModal } from './EditMistakeModal';
import { PaperModal } from './PaperModal';
import { bindModEnter, createButton, renderStatTiles } from './ui';

const GRADES: { grade: ReviewGrade; label: string; key: string; cls: string }[] = [
  { grade: 'again', label: '还是不会', key: '1', cls: 'mod-warning' },
  { grade: 'hard', label: '有点模糊', key: '2', cls: '' },
  { grade: 'good', label: '完全掌握', key: '3', cls: 'mod-cta' },
];

/** Keys typed into any input/textarea must not trigger card shortcuts. */
const typing = (event: KeyboardEvent) =>
  event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;

/**
 * The answering page: try the question, reveal the answer next to your own, see why you got it
 * wrong last time, then grade yourself. Keys: Space (or Mod+Enter in textarea) reveals,
 * 1/2/3 grade, S skips, Z undoes the previous card.
 */
export class ReviewModal extends Modal {
  private session: ReviewSession;
  /** Frontmatter snapshots aligned with saved session steps, for lossless undo. */
  private snapshots: (ReviewSnapshot | null)[] = [];
  /** Holds the rendered markdown of the current card; replaced on every card. */
  private card = new Component();
  private started = 0;
  /** Seconds spent before revealing the answer. */
  private seconds = 0;
  private timer: number | null = null;
  private revealed = false;
  private reveal: () => void = () => {};
  private grade: (grade: ReviewGrade) => void = () => {};

  /**
   * True while a card is loading, saving a grade, or undoing. Keys and clicks then do nothing:
   * otherwise a quick key during loading would reveal or grade the previous card again.
   */
  private busy = false;

  constructor(
    private mneme: Mneme,
    queue: Mistake[],
    private onDone: () => void,
  ) {
    super(mneme.app);
    this.session = new ReviewSession(queue);
  }

  onOpen(): void {
    this.modalEl.addClass('mneme-review');
    this.scope.register([], ' ', (event) => {
      if (typing(event) || this.revealed || this.busy) return true;
      this.reveal();
      return false;
    });
    for (const { grade, key } of GRADES) {
      this.scope.register([], key, (event) => {
        if (typing(event) || !this.revealed || this.busy) return true;
        this.grade(grade);
        return false;
      });
    }
    this.scope.register([], 's', (event) => {
      if (typing(event) || this.busy) return true;
      this.skip();
      return false;
    });
    this.scope.register([], 'z', (event) => {
      if (typing(event) || this.busy || !this.session.canUndo) return true;
      void this.undo();
      return false;
    });
    void this.show();
  }

  private async show(): Promise<void> {
    this.busy = true;
    try {
      await this.drawCard();
    } finally {
      this.busy = false;
    }
  }

  private async drawCard(): Promise<void> {
    // Until the new card is drawn, the shortcuts have nothing to act on.
    this.reveal = () => {};
    this.grade = () => {};
    this.card.unload();
    this.card = new Component();
    this.card.load();
    this.stopTimer();
    this.revealed = false;
    const { contentEl } = this;
    contentEl.empty();

    const current = this.session.current;
    if (!current) {
      this.showSummary();
      return;
    }
    const { mistake, practice } = current;
    const { done, total } = this.session.progress;
    this.setTitle(practice ? '再练一次' : '复习');

    const head = contentEl.createDiv('mneme-review-head');
    const progress = head.createDiv('mneme-progress');
    progress.createDiv('mneme-progress-bar').style.width = `${(done / total) * 100}%`;
    const line = head.createDiv('mneme-review-line');
    line.createSpan({ cls: 'mneme-review-count', text: `${done + 1} / ${total}` });
    const clock = line.createSpan({ cls: 'mneme-review-clock', text: '0 秒' });
    this.started = Date.now();
    this.timer = window.setInterval(() => clock.setText(formatDuration(this.elapsed())), 1000);

    const chips = head.createDiv('mneme-row-tags');
    const chip = (text: string, cls = '') =>
      text && chips.createSpan({ cls: `mneme-tag ${cls}`, text });
    // A chapter and a knowledge point often share a name; show it once.
    const labels = [
      mistake.subject,
      mistake.qtype || questionType('').label,
      mistake.chapter,
      ...mistake.knowledge,
    ];
    for (const label of new Set(labels)) chip(label);
    chip('★'.repeat(Math.min(5, Math.max(1, mistake.difficulty))), 'mneme-stars');
    chip(mistake.reviewCount ? `已复习 ${mistake.reviewCount} 次` : '首次复习');
    if (practice) chip('本轮做错，再练一次', 'mneme-reason');

    const [item] = await this.mneme.repository.items([mistake]);
    // Only this part scrolls: the header and buttons stay put from card to card.
    const body = contentEl.createDiv('mneme-review-body');
    const question = body.createDiv('mneme-review-question markdown-rendered');
    await this.render(
      item.sections.question || '（题目为空，请打开笔记补充）',
      question,
      mistake.path,
    );

    const attempt = body.createEl('textarea', {
      cls: 'mneme-attempt',
      attr: {
        rows: questionType(mistake.qtype).space ? '3' : '1',
        placeholder: '先自己作答（可选），按 Ctrl/Cmd+Enter 或空格查看答案',
      },
    });
    bindModEnter(attempt, () => {
      if (!this.revealed && !this.busy) this.reveal();
    });

    const answer = body.createDiv('mneme-review-answer');
    answer.hide();
    const actions = contentEl.createDiv('mneme-review-actions');
    const left = actions.createDiv('mneme-review-actions-left');
    const right = actions.createDiv('mneme-review-actions-right');
    createButton(left, '打开笔记', () => {
      this.close();
      void this.app.workspace.openLinkText(mistake.path, '', false);
    });
    createButton(left, '编辑信息', () => {
      new EditMistakeModal(this.mneme, [mistake]).open();
    });
    if (this.session.canUndo) {
      createButton(left, '撤销 (Z)', () => void this.undo());
    }
    createButton(left, '跳过 (S)', () => this.skip());
    const revealButton = createButton(right, '显示答案 (空格)', () => this.reveal(), 'mod-cta');

    this.reveal = () => {
      if (this.revealed) return;
      this.revealed = true;
      this.seconds = this.elapsed();
      this.stopTimer();
      void (async () => {
        await this.renderAnswer(answer, mistake, item.sections, attempt.value.trim());
        attempt.hide();
        answer.show();
        revealButton.remove();
        actions.addClass('is-grading');
        answer.scrollIntoView({ block: 'nearest' });
        const day = today();
        for (const { grade, label, key, cls } of GRADES) {
          const when = practice
            ? ''
            : ` · ${nextReviewLabel(mistake, grade, day, this.mneme.settings.intervals)}`;
          createButton(right, `${label}${when} (${key})`, () => this.grade(grade), cls);
        }
      })();
    };
    this.grade = (grade) => void this.record(mistake, grade);
  }

  private async renderAnswer(
    el: HTMLElement,
    mistake: Mistake,
    sections: { answer: string; analysis: string; wrong: string; reflection: string },
    attempt: string,
  ): Promise<void> {
    const compare = el.createDiv('mneme-compare');
    if (attempt) {
      const mine = compare.createDiv('mneme-compare-col');
      mine.createDiv({ cls: 'mneme-compare-title', text: '你的作答' });
      mine.createDiv({ cls: 'mneme-attempt-text', text: attempt });
    }
    const right = compare.createDiv('mneme-compare-col mneme-compare-answer');
    right.createDiv({ cls: 'mneme-compare-title', text: '正确答案' });
    await this.render(
      sections.answer || '（未填写答案）',
      right.createDiv('markdown-rendered'),
      mistake.path,
    );

    if (sections.analysis) {
      const analysis = el.createDiv('mneme-review-block');
      analysis.createDiv({ cls: 'mneme-compare-title', text: '解析' });
      await this.render(sections.analysis, analysis.createDiv('markdown-rendered'), mistake.path);
    }

    // Why it went wrong last time: the most useful reminder, folded so it does not crowd the answer.
    const reasonText = mistake.reasons.length ? `（${mistake.reasons.join('、')}）` : '';
    if (!sections.wrong && !sections.reflection && reasonText) {
      el.createDiv({
        cls: 'mneme-review-block mneme-last-time',
        text: `当时为什么错${reasonText}`,
      });
    } else if (sections.wrong || sections.reflection) {
      const details = el.createEl('details', { cls: 'mneme-review-block mneme-last-time' });
      details.createEl('summary', { text: `当时为什么错${reasonText}` });
      if (sections.wrong) {
        details.createDiv({ cls: 'mneme-compare-title', text: '当时的错解' });
        await this.render(sections.wrong, details.createDiv('markdown-rendered'), mistake.path);
      }
      if (sections.reflection) {
        details.createDiv({ cls: 'mneme-compare-title', text: '反思' });
        await this.render(
          sections.reflection,
          details.createDiv('markdown-rendered'),
          mistake.path,
        );
      }
    }

    // Inline reflection editor so the user can jot down insights without aborting the session.
    const noteEditor = el.createEl('details', { cls: 'mneme-review-block mneme-quick-note' });
    noteEditor.createEl('summary', {
      text: sections.reflection ? '修改反思（不中断复习）' : '补充反思（不中断复习）',
    });
    const box = noteEditor.createEl('textarea', {
      cls: 'mneme-attempt',
      attr: { rows: '3', placeholder: '记录这次复盘的新体会、易错点或解题思路…' },
    });
    box.value = sections.reflection;
    const saveRow = noteEditor.createDiv('mneme-quick-note-actions');
    const saveReflection = async () => {
      try {
        const ok = await this.mneme.editor.updateSection(mistake.path, 'reflection', box.value);
        if (ok) {
          sections.reflection = box.value.trim();
          new Notice('反思已保存到笔记');
        }
      } catch (error) {
        new Notice(`保存反思失败：${error instanceof Error ? error.message : String(error)}`);
      }
    };
    bindModEnter(box, () => void saveReflection());
    createButton(saveRow, '保存反思', () => void saveReflection());

    const similar = this.mneme.repository.similar(mistake, 3);
    if (similar.length) {
      const list = el.createDiv({ cls: 'mneme-review-similar', text: '同类错题：' });
      for (const s of similar) {
        list.createEl('a', { text: s.title }).addEventListener('click', () => {
          this.close();
          void this.app.workspace.openLinkText(s.path, '', false);
        });
      }
    }
  }

  private showSummary(): void {
    const { contentEl } = this;
    const s = this.session.summary();
    this.setTitle('本轮复习完成');
    renderStatTiles(contentEl, [
      { label: '复习', value: s.answered },
      { label: '完全掌握', value: `${s.accuracy}%` },
      { label: '用时', value: formatDuration(s.seconds) },
      { label: '跳过', value: s.skipped },
    ]);
    const meta = [`完全掌握 ${s.good}`, `有点模糊 ${s.hard}`, `还是不会 ${s.again}`];
    if (s.graduated) meta.push(`本轮新掌握 ${s.graduated} 题`);
    contentEl.createDiv({
      cls: 'mneme-review-meta',
      text: meta.join(' · '),
    });

    if (s.weak.length) {
      const weak = contentEl.createDiv('mneme-review-block');
      weak.createDiv({ cls: 'mneme-compare-title', text: '还没完全掌握' });
      for (const m of s.weak) {
        weak
          .createEl('a', { cls: 'mneme-weak-link', text: m.title })
          .addEventListener('click', () => {
            this.close();
            void this.app.workspace.openLinkText(m.path, '', false);
          });
      }
    }

    const actions = contentEl.createDiv('mneme-review-actions');
    const left = actions.createDiv('mneme-review-actions-left');
    if (this.session.canUndo) {
      createButton(left, '撤销上一题 (Z)', () => void this.undo());
    }
    const right = actions.createDiv('mneme-review-actions-right');
    if (s.weak.length) {
      createButton(right, '再练一遍（不计入复习）', () => {
        this.session = new ReviewSession(s.weak, true);
        this.snapshots = [];
        void this.show();
      });
      createButton(
        right,
        '把这些题组卷打印',
        () => {
          this.close();
          new PaperModal(this.mneme, s.weak).open();
        },
        'mod-cta',
      );
    }
    createButton(right, '完成', () => this.close());
  }

  private async record(mistake: Mistake, grade: ReviewGrade): Promise<void> {
    if (!this.revealed || this.busy) return;
    this.busy = true;
    this.revealed = false;
    const isPractice = this.session.current?.practice ?? false;
    let snapshot: ReviewSnapshot | null = null;
    let graduated = false;
    if (!isPractice) {
      try {
        const outcome = await this.mneme.reviews.grade(mistake, grade);
        if (outcome) {
          snapshot = outcome.snapshot;
          graduated = outcome.graduated;
        }
      } catch (error) {
        new Notice(`保存失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }
    this.session.answer(grade, this.seconds, graduated);
    this.snapshots.push(snapshot);
    await this.show();
  }

  private skip(): void {
    if (this.session.finished || this.busy) return;
    this.session.skip();
    this.snapshots.push(null);
    void this.show();
  }

  private async undo(): Promise<void> {
    if (this.busy || !this.session.canUndo) return;
    this.busy = true;
    try {
      const step = this.session.undo();
      const snapshot = this.snapshots.pop() ?? null;
      if (step?.saved && snapshot) {
        try {
          await this.mneme.reviews.restore(step.card.mistake, snapshot);
          new Notice('已撤销上一题评分');
        } catch (error) {
          new Notice(`撤销失败：${error instanceof Error ? error.message : String(error)}`);
        }
      } else if (step) {
        new Notice(step.action === 'skip' ? '已回到上一题' : '已撤销上一题练习');
      }
      await this.drawCard();
    } finally {
      this.busy = false;
    }
  }

  private elapsed(): number {
    return (Date.now() - this.started) / 1000;
  }

  private stopTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private render(markdown: string, el: HTMLElement, path: string) {
    return MarkdownRenderer.render(this.app, markdown, el, path, this.card);
  }

  onClose(): void {
    this.stopTimer();
    this.card.unload();
    this.contentEl.empty();
    this.onDone();
  }
}
