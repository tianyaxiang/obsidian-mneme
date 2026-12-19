import { addIcon } from 'obsidian';

export const MNEME_ICON = 'mneme-book';

/** An open book with a tick: mistakes put right. Drawn on Obsidian's 100×100 icon grid. */
export function registerIcon(): void {
  addIcon(
    MNEME_ICON,
    `<g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M50 30C42 22 28 19 10 20v58c18-1 32 2 40 10 8-8 22-11 40-10V20c-18-1-32 2-40 10z"/>
      <path d="M50 30v58"/>
      <path d="M60 50l8 8 14-17"/>
    </g>`,
  );
}
