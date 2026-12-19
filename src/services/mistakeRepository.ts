import { TFile, type App, type Plugin } from 'obsidian';
import type { NoteIndex } from '../core/noteIndex';
import { formatDate } from '../core/dates';
import { distinct } from '../core/filter';
import type { Mistake } from '../core/model';
import { mistakeNote, parseSections, readMistake, type NewMistake } from '../core/note';
import type { PaperItem } from '../core/paper';
import { SimilarIndex } from '../core/similar';
import { inScope, type StudentScope } from '../core/students';
import { safeFileName } from '../core/text';
import { vaultIndex, watchIndex } from './vaultIndex';
import type { VaultFiles } from './vaultFiles';

export const today = () => formatDate(new Date());

export interface MistakeSuggestions {
  chapters: string[];
  knowledge: string[];
  sources: string[];
}

/** Finds, reads and creates mistake notes; the vault is the database. */
export class MistakeRepository {
  private similarCache: { key: string; index: SimilarIndex } | null = null;
  private suggestionsCache: { key: string; value: MistakeSuggestions } | null = null;

  constructor(
    private app: App,
    private files: VaultFiles,
    private folder: () => string,
    private scope: () => StudentScope,
  ) {
    this.index = vaultIndex(app, readMistake);
  }

  /** Kept current by `watch`; read through `all`, `scoped` and `get`. */
  readonly index: NoteIndex<Mistake>;

  watch(plugin: Plugin): void {
    watchIndex(plugin, this.app, this.index);
  }

  /** Every mistake in the vault. Shared: copy before sorting or changing it. */
  all(): Mistake[] {
    return this.index.all();
  }

  /** Changes whenever a mistake may have changed. */
  get version(): number {
    return this.index.version;
  }

  get(path: string): Mistake | undefined {
    return this.index.get(path);
  }

  /** The current student's mistakes; everything in a single-user book. */
  scoped(): Mistake[] {
    const scope = this.scope();
    return this.all().filter((m) => inScope(m, scope));
  }

  private scopeKey(): string {
    const scope = this.scope();
    return `${this.version}:${scope.students.length ? scope.current : ''}`;
  }

  /** Cached inverted index for 举一反三 within the current student scope. */
  similarIndex(): SimilarIndex {
    const key = this.scopeKey();
    if (this.similarCache?.key !== key) {
      this.similarCache = { key, index: new SimilarIndex(this.scoped()) };
    }
    return this.similarCache.index;
  }

  /** Similar mistakes within the current student scope, powered by SimilarIndex. */
  similar(target: Mistake, limit = 5): Mistake[] {
    return this.similarIndex().find(target, limit);
  }

  /** Distinct chapters, knowledge points and sources for autocomplete in entry forms. */
  suggestions(): MistakeSuggestions {
    const key = this.scopeKey();
    if (this.suggestionsCache?.key !== key) {
      const list = this.scoped();
      this.suggestionsCache = {
        key,
        value: {
          chapters: distinct(list.map((m) => m.chapter)),
          knowledge: distinct(list.flatMap((m) => m.knowledge)),
          sources: distinct(list.map((m) => m.source)),
        },
      };
    }
    return this.suggestionsCache.value;
  }

  file(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
  }

  /** Mistakes with their sections, read from the notes. */
  async items(mistakes: Mistake[]): Promise<PaperItem[]> {
    return Promise.all(
      mistakes.map(async (mistake) => {
        const file = this.file(mistake.path);
        return {
          mistake,
          sections: parseSections(file ? await this.app.vault.cachedRead(file) : ''),
        };
      }),
    );
  }

  /** Where a subject's mistakes go: `<folder>/<subject>`, or `<folder>/<student>/<subject>`. */
  folderFor(subject: string, student = ''): string {
    const base = student ? `${this.folder()}/${safeFileName(student, '学生')}` : this.folder();
    return `${base}/${safeFileName(subject, '其他')}`;
  }

  /** A new note in its subject's folder. */
  create(input: NewMistake): Promise<TFile> {
    const day = today();
    const firstLine =
      input.question.split('\n').find((line) => line.trim() && !line.trim().startsWith('![')) ?? '';
    return this.files.create(
      this.folderFor(input.subject, input.student),
      safeFileName(`${day} ${input.chapter || firstLine || '错题'}`),
      mistakeNote(input, day),
    );
  }

  /** Adds the mistake fields to an existing note, keeping what it already has. */
  async markAsMistake(file: TFile, subject: string, student = ''): Promise<void> {
    const day = today();
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      fm.type = 'mistake';
      fm.subject ??= subject;
      if (student) fm.student ??= student;
      fm.status ??= 'new';
      fm.created ??= day;
      fm.next_review ??= day;
      fm.review_count ??= 0;
      fm.streak ??= 0;
    });
  }
}
