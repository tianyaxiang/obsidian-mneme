import type { App, Plugin, TFile } from 'obsidian';
import { examNote, readExam, type Exam, type NewExam } from '../core/exam';
import type { NoteIndex } from '../core/noteIndex';
import { inScope, type StudentScope } from '../core/students';
import { safeFileName } from '../core/text';
import { vaultIndex, watchIndex } from './vaultIndex';
import type { VaultFiles } from './vaultFiles';

/** Finds and creates exam notes, under `<folder>/考试` or `<folder>/<student>/考试`. */
export class ExamRepository {
  private index: NoteIndex<Exam>;

  constructor(
    private app: App,
    private files: VaultFiles,
    private folder: () => string,
    private scope: () => StudentScope,
  ) {
    this.index = vaultIndex(app, readExam);
  }

  watch(plugin: Plugin): void {
    watchIndex(plugin, this.app, this.index);
  }

  /** Changes whenever an exam may have changed. */
  get version(): number {
    return this.index.version;
  }

  get(path: string): Exam | undefined {
    return this.index.get(path);
  }

  /** The current student's exams, newest first. */
  scoped(): Exam[] {
    const scope = this.scope();
    return this.index
      .all()
      .filter((e) => inScope(e, scope))
      .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  }

  create(input: NewExam): Promise<TFile> {
    const base = input.student
      ? `${this.folder()}/${safeFileName(input.student, '学生')}`
      : this.folder();
    return this.files.create(`${base}/考试`, safeFileName(input.name, '考试'), examNote(input));
  }
}
