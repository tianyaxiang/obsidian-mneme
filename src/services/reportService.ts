import type { TFile } from 'obsidian';
import { buildReport, reportNote, type Report } from '../core/report';
import { safeFileName } from '../core/text';
import { today, type MistakeRepository } from './mistakeRepository';
import type { VaultFiles } from './vaultFiles';

/** Builds learning reports from the vault and saves them as notes. */
export class ReportService {
  constructor(
    private repository: MistakeRepository,
    private files: VaultFiles,
    private folder: () => string,
    private student: () => string,
  ) {}

  build(weeks: number): Report {
    return buildReport(this.repository.scoped(), today(), weeks);
  }

  title(report: Report): string {
    const student = this.student();
    return `${student ? `${student} ` : ''}学情报告 ${report.from} 至 ${report.to}`;
  }

  save(report: Report): Promise<TFile> {
    const title = this.title(report);
    return this.files.create(
      `${this.folder()}/学情报告`,
      safeFileName(title, '学情报告'),
      reportNote(report, title),
    );
  }
}
