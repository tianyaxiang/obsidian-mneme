export interface Bar {
  label: string;
  value: number;
  /** Shown above the bar and in the tooltip; defaults to the value. */
  text?: string;
  /** Hover text; defaults to "label：text". */
  tooltip?: string;
  /** Optional click handler to drill down into the matching library filter. */
  onClick?: () => void;
}

/**
 * A single-series column chart in plain HTML: one accent color, a value above each column, and
 * a tooltip per column. One series only, so no legend: the title names it.
 */
export function columnChart(container: HTMLElement, title: string, bars: Bar[], max?: number) {
  const figure = container.createDiv('mneme-chart');
  figure.createDiv({ cls: 'mneme-chart-title', text: title });
  const plot = figure.createDiv({
    cls: 'mneme-columns',
    attr: { role: 'img', 'aria-label': title },
  });
  const top = Math.max(max ?? 0, ...bars.map((b) => b.value), 1);
  for (const bar of bars) {
    const text = bar.text ?? String(bar.value);
    const column = plot.createDiv({
      cls: 'mneme-column',
      attr: { title: bar.tooltip ?? `${bar.label}：${text}` },
    });
    column.createDiv({ cls: 'mneme-column-value', text: bar.value ? text : '' });
    const track = column.createDiv('mneme-column-track');
    track.createDiv('mneme-column-fill').style.height = `${(bar.value / top) * 100}%`;
    column.createDiv({ cls: 'mneme-column-label', text: bar.label });
  }
}

/** Horizontal bars for ranked categories, labelled at both ends. */
export function rankChart(container: HTMLElement, title: string, bars: Bar[], max?: number) {
  const figure = container.createDiv('mneme-chart');
  figure.createDiv({ cls: 'mneme-chart-title', text: title });
  const top = Math.max(max ?? 0, ...bars.map((b) => b.value), 1);
  for (const bar of bars) {
    const text = bar.text ?? String(bar.value);
    const row = figure.createDiv({
      cls: bar.onClick ? 'mneme-rank is-clickable' : 'mneme-rank',
      attr: { title: bar.tooltip ?? `${bar.label}：${text}` },
    });
    if (bar.onClick) {
      row.addEventListener('click', bar.onClick);
    }
    row.createDiv({ cls: 'mneme-rank-label', text: bar.label });
    row.createDiv('mneme-rank-track').createDiv('mneme-rank-fill').style.width =
      `${(bar.value / top) * 100}%`;
    row.createDiv({ cls: 'mneme-rank-value', text });
  }
}
