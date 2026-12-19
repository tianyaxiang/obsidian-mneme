import { normalizePath, type App } from 'obsidian';

/** Vault file helpers shared by the services. Vault paths always use `/`. */
export class VaultFiles {
  constructor(private app: App) {}

  /** `dir/base.md`, or `dir/base 2.md` and so on when taken. */
  freePath(dir: string, base: string): string {
    for (let n = 1; ; n++) {
      const path = normalizePath(`${dir}/${n === 1 ? base : `${base} ${n}`}.md`);
      if (!this.app.vault.getAbstractFileByPath(path)) return path;
    }
  }

  async ensureFolder(dir: string): Promise<void> {
    const path = normalizePath(dir);
    if (!path || path === '/' || this.app.vault.getAbstractFileByPath(path)) return;
    try {
      await this.app.vault.createFolder(path);
    } catch (error) {
      // Created meanwhile, e.g. by a sync client.
      if (!this.app.vault.getAbstractFileByPath(path)) throw error;
    }
  }

  async create(dir: string, base: string, content: string) {
    await this.ensureFolder(dir);
    return this.app.vault.create(this.freePath(normalizePath(dir), base), content);
  }
}
