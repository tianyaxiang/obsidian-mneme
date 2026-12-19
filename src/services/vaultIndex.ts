import { TFile, type App, type Plugin } from 'obsidian';
import { NoteIndex, type NoteReader } from '../core/noteIndex';

/** A NoteIndex fed from the vault and its metadata cache. */
export function vaultIndex<T>(app: App, read: NoteReader<T>): NoteIndex<T> {
  return new NoteIndex<T>(
    {
      paths: () => app.vault.getMarkdownFiles().map((file) => file.path),
      frontmatter: (path) => {
        const file = app.vault.getAbstractFileByPath(path);
        return file instanceof TFile
          ? app.metadataCache.getFileCache(file)?.frontmatter
          : undefined;
      },
    },
    read,
  );
}

/** Keeps an index current as notes change. Register before anything that redraws. */
export function watchIndex<T>(plugin: Plugin, app: App, index: NoteIndex<T>): void {
  plugin.registerEvent(app.metadataCache.on('changed', (file) => index.update(file.path)));
  plugin.registerEvent(app.vault.on('delete', (file) => index.remove(file.path)));
  plugin.registerEvent(app.vault.on('rename', (file, oldPath) => index.rename(oldPath, file.path)));
  // Notes read while Obsidian was still indexing at startup may have lacked frontmatter: read
  // everything once more when indexing first finishes. `resolved` fires after every later edit
  // too, so only the first one counts.
  const ref = app.metadataCache.on('resolved', () => {
    index.reset();
    app.metadataCache.offref(ref);
  });
  plugin.registerEvent(ref);
}
