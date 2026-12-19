import { normalizePath, type App, type TFile } from 'obsidian';
import { safeFileName } from '../core/text';
import type { VaultFiles } from './vaultFiles';

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
  'image/heic': 'heic',
};

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

/** Saves question photos where Obsidian's attachment setting says, and removes them again. */
export class AttachmentService {
  constructor(
    private app: App,
    private files: VaultFiles,
  ) {}

  /** Whether a dropped or pasted file is an image this service saves. */
  static accepts(file: File): boolean {
    return file.type in EXTENSIONS || /\.(png|jpe?g|gif|webp|bmp|svg|heic)$/i.test(file.name);
  }

  /** Saves an image for a note that will live at `notePath` (it need not exist yet). */
  async save(file: File, notePath: string): Promise<TFile> {
    const extension =
      EXTENSIONS[file.type] ?? /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? 'png';
    const name = `${safeFileName(`错题 ${stamp(new Date())}`)}.${extension}`;
    const path = normalizePath(
      await this.app.fileManager.getAvailablePathForAttachment(name, notePath),
    );
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    await this.files.ensureFolder(dir);
    return this.app.vault.createBinary(path, await file.arrayBuffer());
  }

  async remove(file: TFile): Promise<void> {
    try {
      await this.app.fileManager.trashFile(file);
    } catch {
      // Held open by another program (EBUSY/EPERM on Windows): leave it for the user to tidy.
    }
  }

  /** A URL the app can show the image from. */
  resourcePath(file: TFile): string {
    return this.app.vault.getResourcePath(file);
  }

  /** The embed to write into a note. */
  embed(file: TFile, notePath: string): string {
    return this.app.fileManager.generateMarkdownLink(file, notePath).replace(/^(?!!)/, '!');
  }
}
