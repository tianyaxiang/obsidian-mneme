import type { App, TFile } from 'obsidian';
import { parseGrading, PAPER_TYPE } from '../core/grading';
import { today, type MistakeRepository } from './mistakeRepository';
import type { ReviewService } from './reviewService';

export interface GradingResult {
  correct: number;
  wrong: number;
  missing: number;
}

export interface GradingPreview {
  alreadyGraded: boolean;
  total: number;
  checked: number;
}

/** 批改回填: turns a graded paper's checklist into reviews, once per paper. */
export class GradingService {
  constructor(
    private app: App,
    private repository: MistakeRepository,
    private reviews: ReviewService,
  ) {}

  isPaper(file: TFile): boolean {
    return this.app.metadataCache.getFileCache(file)?.frontmatter?.type === PAPER_TYPE;
  }

  /** Inspects a paper before grading so callers can warn when nothing is checked. */
  async inspect(paper: TFile): Promise<GradingPreview> {
    const fm = this.app.metadataCache.getFileCache(paper)?.frontmatter;
    const alreadyGraded = typeof fm?.graded === 'string' && !!fm.graded;
    const lines = parseGrading(await this.app.vault.read(paper));
    return {
      alreadyGraded,
      total: lines.length,
      checked: lines.filter((l) => l.correct).length,
    };
  }

  /** Records the results; returns null when the paper was graded before. */
  async grade(paper: TFile): Promise<GradingResult | null> {
    // Claim the paper in one frontmatter write before recording anything: the metadata cache
    // lags behind writes, so a check there would let a quick second run grade it again.
    let claimed = false;
    await this.app.fileManager.processFrontMatter(paper, (fm: Record<string, unknown>) => {
      if (typeof fm.graded === 'string' && fm.graded) return;
      fm.graded = today();
      claimed = true;
    });
    if (!claimed) return null;
    const result: GradingResult = { correct: 0, wrong: 0, missing: 0 };
    try {
      const lines = parseGrading(await this.app.vault.read(paper));
      for (const line of lines) {
        // Resolved as Obsidian resolves links, so notes renamed or moved since (whose links Obsidian
        // rewrote, e.g. to the shortest form) are still found.
        const target = this.app.metadataCache.getFirstLinkpathDest(line.path, paper.path);
        const mistake = target ? this.repository.get(target.path) : undefined;
        if (!mistake) {
          result.missing++;
          continue;
        }
        await this.reviews.grade(mistake, line.correct ? 'good' : 'again');
        result[line.correct ? 'correct' : 'wrong']++;
      }
      await this.app.fileManager.processFrontMatter(paper, (fm: Record<string, unknown>) => {
        fm.score = `${result.correct}/${result.correct + result.wrong}`;
      });
      return result;
    } catch (error) {
      // If grading failed before touching any mistake, release the lock so the user can retry.
      if (result.correct === 0 && result.wrong === 0) {
        try {
          await this.app.fileManager.processFrontMatter(paper, (fm: Record<string, unknown>) => {
            fm.graded = '';
          });
        } catch {
          // Best-effort rollback; surface the original error.
        }
      }
      throw error;
    }
  }
}
