/** Removes a UTF-8 BOM and turns CRLF/CR line endings into LF. */
export function normalizeText(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const MAX_NAME = 60;

/** A file name that is valid on Windows, macOS and Linux, and short enough to stay under MAX_PATH. */
export function safeFileName(text: string, fallback = '错题'): string {
  let name = text
    .replace(/!?\[\[[^\]]*\]\]/g, ' ')
    // Control characters are invalid in Windows file names.
    .replace(/[<>:"/\\|?*#^[\]]|\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length > MAX_NAME) name = name.slice(0, MAX_NAME).trim();
  name = name.replace(/[. ]+$/, '');
  if (!name || WINDOWS_RESERVED.test(name)) name = name ? `${name}_` : fallback;
  return name;
}

/** Splits user input such as "函数, 单调性，导数" into tags. */
export function splitList(text: string): string[] {
  return text
    .split(/[,，、;；\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Markdown that must start a line of its own: list, quote, table, heading, code, display math. */
export const startsWithBlock = (text: string) =>
  /^\s*([-*+] |\d+[.)] |>|\||#|```|~~~|\$\$)/.test(text);

/**
 * A numbered item as Markdown lines: the label starts the text's first paragraph, as on a
 * printed paper, unless the text opens with a block that a prefix would break.
 */
export function numberedLines(label: string, text: string): string[] {
  return startsWithBlock(text) ? [label.trimEnd(), '', text, ''] : [label + text, ''];
}
