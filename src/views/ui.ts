import { Modal, Setting, type App } from 'obsidian';

export interface StatTile {
  label: string;
  value: string | number;
  hint?: string;
}

/** Shared button helper used across views and modals. */
export function createButton(
  parent: HTMLElement,
  text: string,
  onClick: () => void,
  cls = '',
): HTMLButtonElement {
  const el = parent.createEl('button', { text });
  if (cls) el.addClass(cls);
  el.addEventListener('click', onClick);
  return el;
}

/** Renders the summary metric grid shared by library, review summary and learning report. */
export function renderStatTiles(container: HTMLElement, tiles: StatTile[]): HTMLElement {
  const bar = container.createDiv('mneme-stats');
  for (const item of tiles) {
    const el = bar.createDiv('mneme-stat');
    el.createDiv({ cls: 'mneme-stat-value', text: String(item.value) });
    el.createDiv({ cls: 'mneme-stat-label', text: item.label });
    if (item.hint) el.setAttr('title', item.hint);
  }
  return bar;
}

/** Asks before an action that is hard to undo. */
export function confirmAction(
  app: App,
  title: string,
  message: string,
  confirmText = '确定',
): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = new Modal(app);
    let answered = false;
    modal.setTitle(title);
    modal.contentEl.createEl('p', { text: message });
    new Setting(modal.contentEl)
      .addButton((b) => b.setButtonText('取消').onClick(() => modal.close()))
      .addButton((b) =>
        b
          .setButtonText(confirmText)
          // setWarning is deprecated and setDestructive needs a newer Obsidian than minAppVersion.
          .setClass('mod-warning')
          .onClick(() => {
            answered = true;
            modal.close();
          }),
      );
    modal.onClose = () => resolve(answered);
    modal.open();
  });
}

/** Binds Ctrl/Cmd+Enter inside a form container to submit cleanly on both Windows and macOS. */
export function bindModEnter(el: HTMLElement, onSubmit: () => void): void {
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      onSubmit();
    }
  });
}

export interface SliderOptions {
  min: number;
  max: number;
  step?: number;
  value: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}

/** Adds a slider paired with a live value badge so users never drag blind. */
export function addSliderWithValue(setting: Setting, options: SliderOptions) {
  const format = options.format ?? ((v: number) => String(v));
  const badge = setting.controlEl.createSpan({
    cls: 'mneme-slider-value',
    text: format(options.value),
  });
  let updateBadge = (v: number) => badge.setText(format(v));
  let setValueRef: ((v: number) => void) | null = null;
  setting.addSlider((s) => {
    s.setLimits(options.min, options.max, options.step ?? 1)
      .setValue(options.value)
      .onChange((v) => {
        updateBadge(v);
        options.onChange(v);
      });
    setValueRef = (v: number) => {
      s.setValue(v);
      updateBadge(v);
    };
  });
  return {
    setValue(v: number) {
      setValueRef?.(v);
    },
    setDisabled(disabled: boolean) {
      setting.setDisabled(disabled);
      setting.settingEl.toggleClass('is-disabled', disabled);
    },
  };
}
