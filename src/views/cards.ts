import { debounce, MarkdownRenderChild, TFile, type MarkdownPostProcessorContext } from 'obsidian';
import { examMistakes, scorePercent } from '../core/exam';
import { STATUS_LABELS } from '../core/model';
import { isDue, type ReviewGrade } from '../core/review';
import type { Mneme } from '../mneme';
import { today } from '../services/mistakeRepository';
import { BatchCaptureModal } from './BatchCaptureModal';
import { EditMistakeModal } from './EditMistakeModal';
import { PaperModal } from './PaperModal';
import { createButton } from './ui';

/**
 * What a ```mneme``` block shows for one kind of note. Add an entry to CARD_KINDS to give a new
 * kind of note a card; the first kind that renders wins.
 */
interface CardKind {
  /** Draws the card and returns true, or returns false when the note is not of this kind. */
  render(el: HTMLElement, mneme: Mneme, path: string): boolean;
  /** Redraw on changes to any indexed mistake/exam, not only this note. */
  watchesAll?: boolean;
}

/** Recent results as marks that read without color too: ✓ 完全掌握, ~ 有点模糊, ✗ 还是不会. */
const MARKS: Record<ReviewGrade, { text: string; label: string }> = {
  good: { text: '✓', label: '完全掌握' },
  hard: { text: '~', label: '有点模糊' },
  again: { text: '✗', label: '还是不会' },
};

function actionsRow(el: HTMLElement) {
  const actions = el.createDiv('mneme-card-actions');
  const button = (text: string, onClick: () => void, cls = '') =>
    createButton(actions, text, onClick, cls);
  return { actions, button };
}

const mistakeCard: CardKind = {
  render(el, mneme, path) {
    const mistake = mneme.repository.get(path);
    if (!mistake) return false;
    const day = today();
    const line = el.createDiv('mneme-card-line');
    line.createSpan({
      cls: `mneme-status mneme-status-${mistake.status}`,
      text: STATUS_LABELS[mistake.status],
    });
    const next =
      mistake.status === 'mastered'
        ? '已掌握，不再安排复习'
        : isDue(mistake, day)
          ? '今天该复习了'
          : `下次复习 ${mistake.nextReview}`;
    line.createSpan({ text: next });
    line.createSpan({
      cls: 'mneme-card-muted',
      text: `已复习 ${mistake.reviewCount} 次 · 连续答对 ${mistake.streak} 次`,
    });

    const recent = mistake.history.slice(-10);
    if (recent.length) {
      const marks = el.createDiv({ cls: 'mneme-card-history', text: '最近：' });
      for (const entry of recent) {
        const mark = MARKS[entry.grade];
        marks.createSpan({
          cls: `mneme-mark-${entry.grade}`,
          text: mark.text,
          attr: { title: `${entry.day} ${mark.label}`, 'aria-label': `${entry.day} ${mark.label}` },
        });
      }
    }

    const { actions, button } = actionsRow(el);
    button('复习这题', () => mneme.startReview([mistake]), 'mod-cta');
    button('编辑信息', () => new EditMistakeModal(mneme, [mistake]).open());
    const similar = mneme.repository.similar(mistake, 3);
    if (similar.length) {
      const links = actions.createDiv({ cls: 'mneme-card-similar', text: '同类：' });
      for (const s of similar) {
        links
          .createEl('a', { text: s.title })
          .addEventListener('click', () => void mneme.app.workspace.openLinkText(s.path, path));
      }
    }
    return true;
  },
};

const examCard: CardKind = {
  watchesAll: true,
  render(el, mneme, path) {
    const exam = mneme.exams.get(path);
    if (!exam) return false;
    const line = el.createDiv('mneme-card-line');
    const percent = scorePercent(exam);
    line.createSpan({
      cls: 'mneme-card-score',
      text:
        exam.score === null
          ? '未填写得分'
          : `得分 ${exam.score}${exam.fullScore ? ` / ${exam.fullScore}` : ''}${percent === null ? '' : `（${percent}%）`}`,
    });
    line.createSpan({
      cls: 'mneme-card-muted',
      text: [exam.subject, exam.date, exam.student].filter(Boolean).join(' · '),
    });

    const mistakes = examMistakes(exam, mneme.repository.all());
    const mastered = mistakes.filter((m) => m.status === 'mastered').length;
    el.createDiv({
      cls: 'mneme-card-line',
      text: mistakes.length
        ? `本次错题 ${mistakes.length} 道，已掌握 ${mastered} 道`
        : '还没有录入本次错题',
    });

    const { button } = actionsRow(el);
    button('录入本次错题', () => new BatchCaptureModal(mneme, exam).open(), 'mod-cta');
    if (mistakes.length) {
      const unmastered = mistakes.filter((m) => m.status !== 'mastered');
      button('复习本次错题', () => mneme.startReview(unmastered.length ? unmastered : mistakes));
      button('本次错题组卷', () => new PaperModal(mneme, mistakes).open());
      button('在错题库中查看', () => void mneme.openLibrary({ exam: exam.name }));
    }
    if (mistakes.length) {
      const list = el.createDiv('mneme-card-similar');
      for (const m of mistakes.slice(0, 20)) {
        list
          .createEl('a', { text: m.title, cls: m.status === 'mastered' ? 'mneme-card-done' : '' })
          .addEventListener('click', () => void mneme.app.workspace.openLinkText(m.path, path));
      }
      if (mistakes.length > 20) {
        list
          .createEl('a', {
            cls: 'mneme-card-muted',
            text: `还有 ${mistakes.length - 20} 道，查看全部 →`,
          })
          .addEventListener('click', () => void mneme.openLibrary({ exam: exam.name }));
      }
    }
    return true;
  },
};

const CARD_KINDS: CardKind[] = [mistakeCard, examCard];

/** Draws the card of the note a ```mneme``` block is in, and keeps it current. */
class NoteCard extends MarkdownRenderChild {
  private kind: CardKind | null = null;

  constructor(
    el: HTMLElement,
    private mneme: Mneme,
    private path: string,
  ) {
    super(el);
  }

  onload(): void {
    this.render();
    const later = debounce(() => this.render(), 250, true);
    // React immediately when this note's own frontmatter parses right after creation.
    this.registerEvent(
      this.mneme.app.metadataCache.on('changed', (file) => {
        if (file.path === this.path) later();
      }),
    );
    // Track renames of this note so subsequent updates keep pointing to it.
    this.registerEvent(
      this.mneme.app.vault.on('rename', (file, oldPath) => {
        if (oldPath === this.path) {
          this.path = file.path;
          later();
        }
      }),
    );
    // Subscribe to indexed mistake/exam/student/day changes instead of every unrelated note edit.
    this.register(
      this.mneme.subscribe(() => {
        if (this.kind?.watchesAll || !this.kind) later();
      }),
    );
  }

  private render(): void {
    const el = this.containerEl;
    el.empty();
    el.addClass('mneme-card');
    this.kind = CARD_KINDS.find((kind) => kind.render(el, this.mneme, this.path)) ?? null;
    // A note just created may not be parsed yet: show nothing until its frontmatter is known;
    // the 'changed' event then draws the card.
    const file = this.mneme.app.vault.getAbstractFileByPath(this.path);
    const parsed =
      file instanceof TFile && !!this.mneme.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!this.kind && parsed) {
      el.createDiv({
        cls: 'mneme-hint',
        text: '这不是错题或考试笔记：可用命令“将当前笔记标记为错题”加入错题库。',
      });
    }
  }
}

export function renderNoteCard(mneme: Mneme, el: HTMLElement, ctx: MarkdownPostProcessorContext) {
  ctx.addChild(new NoteCard(el, mneme, ctx.sourcePath));
}
