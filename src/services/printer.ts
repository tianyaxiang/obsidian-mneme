import { Component, MarkdownRenderer, type App } from 'obsidian';
import { printablePaper } from '../core/grading';

export interface PrintOptions {
  title: string;
  columns: 1 | 2;
}

const waitForImages = (doc: Document, timeout = 5000) =>
  Promise.race([
    Promise.all(
      Array.from(doc.images).map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((done) => {
              img.addEventListener('load', done);
              img.addEventListener('error', done);
            }),
      ),
    ),
    new Promise((done) => window.setTimeout(done, timeout)),
  ]);

const isHeading = (el: HTMLElement) =>
  /^H[23]$/.test(el.tagName) || !!el.querySelector(':scope > h2, :scope > h3');

/**
 * Gathers each question, from its start marker up to the next marker or heading, into one box,
 * so print styles can keep a question on one page and in one column. Section headings just
 * before a question go into its box, so a heading is never left alone at the foot of a column
 * or page.
 */
function boxQuestions(root: HTMLElement): void {
  let box: HTMLElement | null = null;
  let headings: HTMLElement[] = [];
  for (const child of Array.from(root.children) as HTMLElement[]) {
    if (child.matches('.mneme-question-start') || child.querySelector('.mneme-question-start')) {
      box = createDiv('mneme-question');
      root.insertBefore(box, headings[0] ?? child);
      for (const heading of headings) box.appendChild(heading);
      headings = [];
      child.remove();
    } else if (isHeading(child)) {
      box = null;
      headings.push(child);
    } else if (child.querySelector('h1, .mneme-page-break') || child.matches('h1')) {
      // The title and the answer key's page break stay where they are.
      box = null;
      headings = [];
    } else if (box) {
      box.appendChild(child);
    } else {
      headings = [];
    }
  }
}

/**
 * Splits the paper at its page breaks into sections, which print styles lay out in columns: a
 * page break inside a multi-column box would only move on to the next column.
 */
function splitPages(root: HTMLElement): void {
  let page = createDiv('mneme-page');
  const children = Array.from(root.children) as HTMLElement[];
  root.appendChild(page);
  for (const child of children) {
    if (child.matches('.mneme-page-break') || child.querySelector('.mneme-page-break')) {
      root.insertBefore(child, null);
      page = createDiv('mneme-page');
      root.appendChild(page);
    } else {
      page.appendChild(child);
    }
  }
  // A page without questions, such as the cover, reads better as one column.
  for (const section of Array.from(root.querySelectorAll<HTMLElement>('.mneme-page'))) {
    if (!section.querySelector('.mneme-question')) section.addClass('mneme-page-plain');
  }
}

/**
 * Waits until Obsidian's asynchronous embeds/MathJax finish settling into `holder`: resolves once
 * DOM mutations stay quiet for `quietMs`, bounded by `maxMs` so slow machines do not drop embeds
 * while normal papers stay snappy.
 */
function waitForEmbeds(holder: HTMLElement, quietMs = 180, maxMs = 800): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    let quietTimer = window.setTimeout(finish, quietMs);
    const maxTimer = window.setTimeout(finish, maxMs);
    const observer = new MutationObserver(() => {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(finish, quietMs);
    });
    observer.observe(holder, { childList: true, subtree: true, attributes: true });
    function finish() {
      if (settled) return;
      settled = true;
      observer.disconnect();
      window.clearTimeout(quietTimer);
      window.clearTimeout(maxTimer);
      resolve();
    }
  });
}

/**
 * Renders a paper the way Obsidian does (embedded images, math, callouts) into an iframe styled
 * for A4. The same rendering serves the preview and the printout, so what is previewed is printed.
 */
export async function renderPaper(
  app: App,
  frame: HTMLIFrameElement,
  markdown: string,
  sourcePath: string,
  options: PrintOptions,
): Promise<void> {
  const component = new Component();
  component.load();
  const holder = createDiv({ cls: 'markdown-rendered mneme-print-holder' });
  document.body.appendChild(holder);
  try {
    await MarkdownRenderer.render(app, printablePaper(markdown), holder, sourcePath, component);
    await waitForEmbeds(holder);
    boxQuestions(holder);
    splitPages(holder);
    const doc = frame.contentDocument;
    if (!doc) throw new Error('无法创建打印页面');
    doc.title = options.title;
    // Copies Obsidian's styles (MathJax, callouts) and this plugin's styles.css, whose
    // `.mneme-print` rules lay out the page. Once per frame: previews render again and again.
    if (!doc.head.querySelector('[data-mneme-styles]')) {
      for (const sheet of Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))) {
        const copy = doc.importNode(sheet, true) as HTMLElement;
        copy.dataset.mnemeStyles = '';
        doc.head.appendChild(copy);
      }
    }
    doc.body.className = `theme-light markdown-rendered mneme-print mneme-columns-${options.columns}`;
    // Plain DOM inside the frame: Obsidian adds helpers such as empty() only to its own windows.
    doc.body.replaceChildren();
    doc.body.appendChild(doc.importNode(holder, true));
    await waitForImages(doc);
  } finally {
    component.unload();
    holder.remove();
  }
}

/** Prints a paper from a hidden iframe, so the workspace itself is not printed. */
export async function printPaper(
  app: App,
  markdown: string,
  sourcePath: string,
  options: PrintOptions,
): Promise<void> {
  const frame = document.body.createEl('iframe', { cls: 'mneme-print-frame' });
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    frame.remove();
  };
  try {
    await renderPaper(app, frame, markdown, sourcePath, options);
    const win = frame.contentWindow;
    if (win) {
      win.addEventListener('afterprint', cleanup, { once: true });
    }
    printFrame(frame);
    // Fallback in case a platform does not fire afterprint after the dialog closes.
    window.setTimeout(cleanup, 60_000);
  } catch (error) {
    cleanup();
    throw error;
  }
}

/** Opens the system print dialog for a frame that already holds a rendered paper. */
export function printFrame(frame: HTMLIFrameElement): void {
  const win = frame.contentWindow;
  if (!win) throw new Error('无法创建打印窗口');
  win.focus();
  win.print();
}
