import {
  FuzzySuggestModal,
  MarkdownView,
  Notice,
  Platform,
  type Command,
  type TFile,
} from 'obsidian';
import { CARD_BLOCK } from './core/card';
import type { Mneme } from './mneme';
import { printPaper } from './services/printer';
import { AddMistakeModal } from './views/AddMistakeModal';
import { BatchCaptureModal } from './views/BatchCaptureModal';
import { ExamModal } from './views/ExamModal';
import { createSamples } from './views/samples';
import { confirmAction } from './views/ui';

class StudentSuggestModal extends FuzzySuggestModal<string> {
  constructor(private mneme: Mneme) {
    super(mneme.app);
    this.setPlaceholder('切换到哪位学生？');
  }
  getItems(): string[] {
    return this.mneme.settings.students;
  }
  getItemText(item: string): string {
    return item === this.mneme.settings.currentStudent ? `${item}（当前）` : item;
  }
  onChooseItem(item: string): void {
    void this.mneme.switchStudent(item).then(() => new Notice(`已切换到 ${item}`));
  }
}

/** The open note, if it is a saved paper. */
const activePaper = (mneme: Mneme): TFile | null => {
  const file = mneme.app.workspace.getActiveViewOfType(MarkdownView)?.file ?? null;
  return file && mneme.grading.isPaper(file) ? file : null;
};

async function gradePaper(mneme: Mneme, paper: TFile): Promise<void> {
  try {
    const preview = await mneme.grading.inspect(paper);
    if (preview.alreadyGraded) {
      new Notice('这份试卷已经批改过了');
      return;
    }
    if (preview.total === 0) {
      new Notice('试卷中没有找到批改清单');
      return;
    }
    if (preview.checked === 0) {
      const ok = await confirmAction(
        mneme.app,
        '确认批改结果',
        `当前没有勾选任何做对的题，继续批改会把全部 ${preview.total} 道题记为“还是不会”。确定继续吗？`,
        '仍要批改',
      );
      if (!ok) return;
    }
    const result = await mneme.grading.grade(paper);
    if (!result) {
      new Notice('这份试卷已经批改过了');
      return;
    }
    const missing = result.missing ? `，${result.missing} 题找不到原错题` : '';
    new Notice(`批改完成：做对 ${result.correct} 题，做错 ${result.wrong} 题${missing}`);
  } catch (error) {
    new Notice(`批改失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Every command. To add one, append a factory here; main.ts registers the list as is. */
export const COMMANDS: ((mneme: Mneme) => Command)[] = [
  (mneme) => ({
    id: 'grade-paper',
    name: '按批改结果更新复习',
    checkCallback: (checking) => {
      const paper = activePaper(mneme);
      if (!paper) return false;
      if (!checking) void gradePaper(mneme, paper);
      return true;
    },
  }),
  (mneme) => ({
    id: 'print-paper',
    name: '打印当前试卷',
    checkCallback: (checking) => {
      const paper = activePaper(mneme);
      if (!paper || !Platform.isDesktopApp) return false;
      if (!checking) {
        void mneme.app.vault.read(paper).then((markdown) =>
          printPaper(mneme.app, markdown, paper.path, {
            title: paper.basename,
            columns: mneme.settings.paper.columns,
          }),
        );
      }
      return true;
    },
  }),
  (mneme) => ({
    id: 'open-library',
    name: '打开错题库',
    callback: () => void mneme.openLibrary(),
  }),
  (mneme) => ({
    id: 'switch-student',
    name: '切换学生',
    checkCallback: (checking) => {
      if (!mneme.settings.students.length) return false;
      if (!checking) new StudentSuggestModal(mneme).open();
      return true;
    },
  }),
  (mneme) => ({
    id: 'open-report',
    name: '打开学情报告',
    callback: () => void mneme.openReport(),
  }),
  (mneme) => ({
    id: 'add-mistake',
    name: '新建错题',
    callback: () => new AddMistakeModal(mneme).open(),
  }),
  (mneme) => ({
    id: 'create-samples',
    name: '生成示例数据（体验全部功能）',
    callback: () => void createSamples(mneme),
  }),
  (mneme) => ({
    id: 'remove-samples',
    name: '删除示例数据',
    checkCallback: (checking) => {
      if (!mneme.samples.find().length) return false;
      if (!checking) {
        void mneme.samples.remove().then((count) => new Notice(`已删除 ${count} 条示例笔记`));
      }
      return true;
    },
  }),
  (mneme) => ({
    id: 'new-exam',
    name: '新建考试',
    callback: () => new ExamModal(mneme).open(),
  }),
  (mneme) => ({
    id: 'batch-capture',
    name: '批量录入错题（多张照片）',
    callback: () => new BatchCaptureModal(mneme).open(),
  }),
  (mneme) => ({
    id: 'add-mistake-from-selection',
    name: '用选中文本新建错题',
    editorCheckCallback: (checking, editor) => {
      const text = editor.getSelection();
      if (!text) return false;
      if (!checking) new AddMistakeModal(mneme, text).open();
      return true;
    },
  }),
  (mneme) => ({
    id: 'mark-as-mistake',
    name: '将当前笔记标记为错题',
    checkCallback: (checking) => {
      const file = mneme.app.workspace.getActiveViewOfType(MarkdownView)?.file;
      if (!file) return false;
      if (!checking) {
        void mneme.repository
          .markAsMistake(file, mneme.settings.subjects[0] ?? '', mneme.settings.currentStudent)
          .then(() => new Notice('已加入错题库'));
      }
      return true;
    },
  }),
  (mneme) => ({
    id: 'insert-card',
    name: '在错题笔记中插入错题卡片',
    editorCheckCallback: (checking, editor, ctx) => {
      const file = ctx.file;
      if (!file || !mneme.repository.get(file.path)) return false;
      if (editor.getValue().includes(CARD_BLOCK)) return false;
      if (!checking) {
        // Right after the frontmatter, where new notes have it.
        const end = mneme.app.metadataCache.getFileCache(file)?.frontmatterPosition?.end.line;
        const line = end === undefined ? 0 : end + 1;
        editor.replaceRange(`\n${CARD_BLOCK}\n`, { line, ch: 0 });
      }
      return true;
    },
  }),
  (mneme) => ({
    id: 'review-due',
    name: '复习今日错题',
    callback: () => mneme.startReview(),
  }),
];
