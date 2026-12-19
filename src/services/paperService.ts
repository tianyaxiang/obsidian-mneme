import type { TFile } from 'obsidian';
import type { Mistake } from '../core/model';
import { buildPaper, type PaperOptions } from '../core/paper';
import { withVariants } from '../core/similar';
import { safeFileName } from '../core/text';
import { today, type MistakeRepository } from './mistakeRepository';
import type { VaultFiles } from './vaultFiles';

export interface Paper {
  markdown: string;
  title: string;
}

/** Assembles papers from mistakes and saves them as notes. Printing is the printer's job. */
export class PaperService {
  constructor(
    private repository: MistakeRepository,
    private files: VaultFiles,
    private folder: () => string,
  ) {}

  async compose(mistakes: Mistake[], options: PaperOptions): Promise<Paper> {
    const chosen = withVariants(mistakes, this.repository.scoped(), options.variants);
    const items = await this.repository.items(chosen);
    return { markdown: buildPaper(items, options, today()), title: options.title };
  }

  save(paper: Paper): Promise<TFile> {
    return this.files.create(
      this.folder(),
      safeFileName(`${today()} ${paper.title}`, '组卷'),
      paper.markdown,
    );
  }
}
