import type { App, TFile } from 'obsidian';
import { addDays } from '../core/dates';
import { SAMPLE_EXAM, SAMPLE_KEY, SAMPLE_MISTAKES, sampleReviewState } from '../core/sampleData';
import type { ExamRepository } from './examRepository';
import { today, type MistakeRepository } from './mistakeRepository';

/** Writes the sample book into the vault, and removes exactly those notes again. */
export class SampleDataService {
  constructor(
    private app: App,
    private repository: MistakeRepository,
    private exams: ExamRepository,
    private student: () => string,
  ) {}

  async create(): Promise<number> {
    const day = today();
    const before = (days: number) => addDays(day, -days);
    const student = this.student();
    const exam = await this.exams.create({
      ...SAMPLE_EXAM,
      student,
      date: before(SAMPLE_EXAM.daysAgo),
    });
    await this.mark(exam, { [SAMPLE_KEY]: true });
    for (const sample of SAMPLE_MISTAKES) {
      const file = await this.repository.create({
        ...sample.input,
        student,
        exam: sample.inExam ? exam.basename : undefined,
      });
      await this.mark(file, {
        ...sampleReviewState(sample, before),
        created: before(Math.max(SAMPLE_EXAM.daysAgo, ...sample.reviews.map((r) => r.daysAgo))),
      });
    }
    return SAMPLE_MISTAKES.length;
  }

  /** Notes made by `create`, in the whole vault. */
  find(): TFile[] {
    return this.app.vault
      .getMarkdownFiles()
      .filter(
        (file) => this.app.metadataCache.getFileCache(file)?.frontmatter?.[SAMPLE_KEY] === true,
      );
  }

  /** Moves the sample notes to the trash; returns how many. */
  async remove(): Promise<number> {
    let done = 0;
    for (const file of this.find()) {
      try {
        await this.app.fileManager.trashFile(file);
        done++;
      } catch {
        // Held open on Windows (EBUSY/EPERM): left for the user; the count says how many went.
      }
    }
    return done;
  }

  private mark(file: TFile, fields: Record<string, unknown>): Promise<void> {
    return this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      Object.assign(fm, fields);
    });
  }
}
