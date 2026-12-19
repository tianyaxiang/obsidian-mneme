import type { Mistake } from './model';
import { readMistake } from './note';

/** Where the index reads notes from: in the plugin, the vault and its metadata cache. */
export interface NoteSource {
  /** Paths of every Markdown note. */
  paths(): string[];
  frontmatter(path: string): Record<string, unknown> | undefined;
}

const isNote = (path: string) => path.toLowerCase().endsWith('.md');

/** Turns a note's frontmatter into a record, or null when the note is not one. */
export type NoteReader<T> = (
  path: string,
  frontmatter: Record<string, unknown> | undefined,
) => T | null;

/**
 * Every note of one kind in the vault, read once and then kept current note by note, so views
 * and counts do not rescan the whole vault each time they draw. A new kind of note needs only a
 * reader.
 */
export class NoteIndex<T> {
  private byPath: Map<string, T> | null = null;
  private list: T[] | null = null;
  /** Goes up whenever the records may have changed, so views redraw only then. */
  version = 0;

  constructor(
    private source: NoteSource,
    private read: NoteReader<T>,
  ) {}

  /** All records. Shared between callers: copy before sorting or changing it. */
  all(): T[] {
    this.list ??= [...this.map().values()];
    return this.list;
  }

  get(path: string): T | undefined {
    return this.map().get(path);
  }

  /** A note was created or its frontmatter changed. */
  update(path: string): void {
    // Until the first read there is nothing to keep current.
    if (!this.byPath || !isNote(path)) return;
    const record = this.read(path, this.source.frontmatter(path));
    const had = this.byPath.has(path);
    if (record) this.byPath.set(path, record);
    else this.byPath.delete(path);
    if (record || had) {
      this.list = null;
      this.version++;
    }
  }

  remove(path: string): void {
    if (this.byPath?.delete(path)) {
      this.list = null;
      this.version++;
    }
  }

  rename(oldPath: string, newPath: string): void {
    this.remove(oldPath);
    this.update(newPath);
  }

  /** Reads everything again on next use, e.g. after the metadata cache finished indexing. */
  reset(): void {
    this.byPath = null;
    this.list = null;
    this.version++;
  }

  private map(): Map<string, T> {
    if (!this.byPath) {
      this.byPath = new Map();
      for (const path of this.source.paths()) {
        const record = this.read(path, this.source.frontmatter(path));
        if (record) this.byPath.set(path, record);
      }
    }
    return this.byPath;
  }
}

/** The index of mistake notes. */
export class MistakeIndex extends NoteIndex<Mistake> {
  constructor(source: NoteSource) {
    super(source, (path, frontmatter) => readMistake(path, frontmatter));
  }
}
