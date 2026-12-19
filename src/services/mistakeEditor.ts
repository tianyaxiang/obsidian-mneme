import type { App } from 'obsidian';
import type { BatchAction } from '../core/batchActions';
import { applyPatch, writeMeta, type MetaPatch, type MistakeMeta } from '../core/metadata';
import type { SectionKey } from '../core/model';
import { replaceSection } from '../core/note';
import { today, type MistakeRepository } from './mistakeRepository';

/** Changes existing mistake notes: their fields, sections, review state, or whether they exist. */
export class MistakeEditor {
  constructor(
    private app: App,
    private repository: MistakeRepository,
  ) {}

  /** Replaces the fields of one mistake. */
  async edit(path: string, meta: MistakeMeta): Promise<void> {
    await this.update([path], (fm) => writeMeta(fm, meta));
  }

  /** Replaces one `##` section of a mistake note in place, e.g. reflection edited during review. */
  async updateSection(path: string, key: SectionKey, content: string): Promise<boolean> {
    const file = this.repository.file(path);
    if (!file) return false;
    await this.app.vault.process(file, (markdown) => replaceSection(markdown, key, content));
    return true;
  }

  /** Applies the same patch to many mistakes; returns how many were changed. */
  patch(paths: string[], patch: MetaPatch): Promise<number> {
    return this.update(paths, (fm) => applyPatch(fm, patch));
  }

  run(paths: string[], action: BatchAction): Promise<number> {
    const day = today();
    return this.update(paths, (fm) => action.apply(fm, day));
  }

  /**
   * Moves notes to the trash, as Obsidian's own delete does. Notes another program holds open
   * (EBUSY/EPERM on Windows) are skipped and returned in `failed`.
   */
  async trash(paths: string[]): Promise<{ done: number; failed: string[] }> {
    let done = 0;
    const failed: string[] = [];
    for (const path of paths) {
      const file = this.repository.file(path);
      if (!file) continue;
      try {
        await this.app.fileManager.trashFile(file);
        done++;
      } catch {
        failed.push(file.basename);
      }
    }
    return { done, failed };
  }

  private async update(
    paths: string[],
    change: (fm: Record<string, unknown>) => void,
  ): Promise<number> {
    let done = 0;
    for (const path of paths) {
      const file = this.repository.file(path);
      if (!file) continue;
      await this.app.fileManager.processFrontMatter(file, change);
      done++;
    }
    return done;
  }
}
