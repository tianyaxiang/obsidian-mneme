import { Notice, type TFile } from 'obsidian';
import { AttachmentService } from '../services/attachmentService';

export interface ImageInputOptions {
  attachments: AttachmentService;
  /** Where the note will be created; decides the attachment folder and link form. */
  notePath: () => string;
  /** Called for every saved image, e.g. to delete it if the dialog is cancelled. */
  onSaved: (file: TFile) => void;
  /** Called when the user removes a previously attached image from the thumbnail strip. */
  onRemoved?: (file: TFile) => void;
  /** Called after the textarea's value changed. */
  onChange: (value: string) => void;
}

/**
 * Lets a textarea take images: paste, drop, or pick (the camera on phones). Each image is saved
 * at once and its embed inserted at the cursor; thumbnails show under the textarea with a remove
 * button so mis-pasted images can be discarded right away.
 */
export function attachImageInput(
  container: HTMLElement,
  textarea: HTMLTextAreaElement,
  options: ImageInputOptions,
): void {
  const bar = container.createDiv('mneme-image-bar');
  const pick = bar.createEl('button', { text: '添加图片', attr: { type: 'button' } });
  bar.createSpan({ cls: 'mneme-hint', text: '也可直接粘贴或拖入图片' });
  const thumbs = container.createDiv('mneme-thumbs');
  const input = bar.createEl('input', { type: 'file', attr: { accept: 'image/*', multiple: '' } });
  input.hide();

  const insert = (text: string) => {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? start;
    const before = textarea.value.slice(0, start);
    const block = `${before && !before.endsWith('\n') ? '\n' : ''}${text}\n`;
    textarea.value = before + block + textarea.value.slice(end);
    textarea.selectionStart = textarea.selectionEnd = start + block.length;
    options.onChange(textarea.value);
  };

  const removeEmbed = (embed: string) => {
    const escaped = embed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    textarea.value = textarea.value
      .replace(new RegExp(`\\n?${escaped}\\n?`), '\n')
      .replace(/^\n+|\n{3,}/g, (m) => (m.length >= 3 ? '\n\n' : ''))
      .trimEnd();
    options.onChange(textarea.value);
  };

  const add = async (files: File[]) => {
    for (const file of files.filter((f) => AttachmentService.accepts(f))) {
      try {
        const saved = await options.attachments.save(file, options.notePath());
        options.onSaved(saved);
        const embed = options.attachments.embed(saved, options.notePath());
        insert(embed);
        const item = thumbs.createDiv('mneme-capture-item');
        item.createEl('img', {
          cls: 'mneme-thumb',
          attr: { src: options.attachments.resourcePath(saved), alt: saved.name },
        });
        item
          .createEl('button', {
            cls: 'mneme-capture-remove',
            text: '×',
            attr: { type: 'button', title: '移除此图片' },
          })
          .addEventListener('click', () => {
            item.remove();
            removeEmbed(embed);
            options.onRemoved?.(saved);
            void options.attachments.remove(saved);
          });
      } catch (error) {
        new Notice(`图片保存失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };

  pick.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    void add(Array.from(input.files ?? []));
    input.value = '';
  });
  textarea.addEventListener('paste', (event) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.some((f) => AttachmentService.accepts(f))) return;
    event.preventDefault();
    void add(files);
  });
  textarea.addEventListener('dragover', (event) => event.preventDefault());
  textarea.addEventListener('drop', (event) => {
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (!files.some((f) => AttachmentService.accepts(f))) return;
    event.preventDefault();
    void add(files);
  });
}
