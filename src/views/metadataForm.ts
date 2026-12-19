import { Setting } from 'obsidian';
import type { MistakeMeta } from '../core/metadata';
import { QUESTION_TYPES } from '../core/questionTypes';
import { splitList } from '../core/text';
import type { MistakeSuggestions } from '../services/mistakeRepository';
import type { MnemeSettings } from '../settings';
import { addSliderWithValue } from './ui';

export interface MetadataFormOptions {
  /**
   * Batch mode: every field starts empty and may stay empty, meaning "leave as is"; knowledge
   * points and causes are added to what each note has.
   */
  batch?: boolean;
  /** Existing exam names for the optional exam selector. */
  exams?: string[];
  /** Existing chapters, knowledge points and sources for autocomplete. */
  suggestions?: MistakeSuggestions;
  /** Hide the exam selector (e.g. when already capturing mistakes for a specific exam). */
  hideExam?: boolean;
}

let listSeq = 0;

function attachDatalist(container: HTMLElement, input: HTMLInputElement, values: string[]) {
  if (!values.length) return;
  const id = `mneme-dl-${++listSeq}`;
  const list = container.createEl('datalist', { attr: { id } });
  for (const value of values) list.createEl('option', { attr: { value } });
  input.setAttr('list', id);
}

/**
 * The fields of a mistake (subject, grade, type, chapter, knowledge, source, exam, difficulty,
 * causes), shared by the add, edit, batch-edit and batch-capture dialogs. Edits `meta` in place.
 */
export function renderMetadataForm(
  container: HTMLElement,
  meta: MistakeMeta,
  settings: MnemeSettings,
  options: MetadataFormOptions = {},
): void {
  const batch = options.batch ?? false;
  const keep = '（不修改）';
  const suggestions = options.suggestions;
  const withCurrent = (values: string[], current: string) =>
    current && !values.includes(current) ? [...values, current] : values;

  if (settings.students.length) {
    new Setting(container).setName('学生').addDropdown((d) => {
      if (batch) d.addOption('', keep);
      for (const s of withCurrent(settings.students, meta.student)) d.addOption(s, s);
      d.setValue(meta.student).onChange((v) => (meta.student = v));
    });
  }
  new Setting(container)
    .setName('学科 / 年级')
    .addDropdown((d) => {
      if (batch) d.addOption('', keep);
      for (const s of withCurrent(settings.subjects, meta.subject)) d.addOption(s, s);
      d.setValue(meta.subject).onChange((v) => (meta.subject = v));
    })
    .addDropdown((d) => {
      if (batch) d.addOption('', keep);
      for (const g of withCurrent(settings.grades, meta.grade)) d.addOption(g, g);
      d.setValue(meta.grade).onChange((v) => (meta.grade = v));
    });
  new Setting(container).setName('题型').addDropdown((d) => {
    if (batch) d.addOption('', keep);
    const types = QUESTION_TYPES.map((t) => t.label);
    for (const t of withCurrent(types, meta.qtype)) d.addOption(t, t);
    d.setValue(meta.qtype).onChange((v) => (meta.qtype = v));
  });
  const text = (
    name: string,
    key: 'chapter' | 'source',
    placeholder: string,
    datalist?: string[],
  ) =>
    new Setting(container).setName(name).addText((t) => {
      t.setPlaceholder(batch ? keep : placeholder)
        .setValue(meta[key])
        .onChange((v) => (meta[key] = v.trim()));
      if (datalist?.length) attachDatalist(container, t.inputEl, datalist);
    });
  text('章节', 'chapter', '如：二次函数', suggestions?.chapters);

  let knowledgeInput: HTMLInputElement | null = null;
  const knowledgeSetting = new Setting(container)
    .setName(batch ? '追加知识点' : '知识点')
    .setDesc('用逗号分隔')
    .addText((t) => {
      knowledgeInput = t.inputEl;
      t.setPlaceholder('如：顶点式，最值')
        .setValue(meta.knowledge.join('，'))
        .onChange((v) => {
          meta.knowledge = splitList(v);
          syncKnowledgeChips();
        });
    });
  const knowledgeChips: { name: string; el: HTMLButtonElement }[] = [];
  const syncKnowledgeChips = () => {
    for (const item of knowledgeChips) {
      item.el.toggleClass('is-active', meta.knowledge.includes(item.name));
    }
  };
  const candidateKnowledge = suggestions?.knowledge.slice(0, 8) ?? [];
  if (candidateKnowledge.length) {
    const pickRow = knowledgeSetting.settingEl.createDiv('mneme-chips mneme-suggest-chips');
    for (const name of candidateKnowledge) {
      const chip = pickRow.createEl('button', {
        text: name,
        cls: 'mneme-chip',
        attr: { type: 'button' },
      });
      chip.toggleClass('is-active', meta.knowledge.includes(name));
      chip.addEventListener('click', () => {
        const on = !meta.knowledge.includes(name);
        meta.knowledge = on ? [...meta.knowledge, name] : meta.knowledge.filter((k) => k !== name);
        if (knowledgeInput) knowledgeInput.value = meta.knowledge.join('，');
        syncKnowledgeChips();
      });
      knowledgeChips.push({ name, el: chip });
    }
  }

  text('来源', 'source', '如：期中考试 第 12 题', suggestions?.sources);

  const examOptions = options.exams ?? [];
  const currentExam = meta.exam ?? '';
  if (!options.hideExam && (examOptions.length || currentExam)) {
    new Setting(container).setName('所属考试').addDropdown((d) => {
      d.addOption('', batch ? keep : '不关联考试');
      for (const e of withCurrent(examOptions, currentExam)) d.addOption(e, e);
      d.setValue(currentExam).onChange((v) => (meta.exam = v));
    });
  }

  const difficulty = new Setting(container).setName('难度');
  if (batch) {
    difficulty.addDropdown((d) => {
      d.addOption('0', keep);
      for (let n = 1; n <= 5; n++) d.addOption(String(n), '★'.repeat(n));
      d.setValue(String(meta.difficulty)).onChange((v) => (meta.difficulty = Number(v)));
    });
  } else {
    addSliderWithValue(difficulty, {
      min: 1,
      max: 5,
      step: 1,
      value: meta.difficulty || 3,
      format: (v) => '★'.repeat(v),
      onChange: (v) => (meta.difficulty = v),
    });
  }

  const reasons = new Setting(container)
    .setName(batch ? '追加错因' : '错因')
    .settingEl.createDiv('mneme-chips');
  for (const reason of withReasons(settings.reasons, meta.reasons)) {
    const chip = reasons.createEl('button', {
      text: reason,
      cls: 'mneme-chip',
      attr: { type: 'button' },
    });
    chip.toggleClass('is-active', meta.reasons.includes(reason));
    chip.addEventListener('click', () => {
      const on = !meta.reasons.includes(reason);
      meta.reasons = on ? [...meta.reasons, reason] : meta.reasons.filter((r) => r !== reason);
      chip.toggleClass('is-active', on);
    });
  }
}

/** Configured causes, plus any a note uses that are no longer configured. */
const withReasons = (configured: string[], used: string[]) => [
  ...configured,
  ...used.filter((r) => !configured.includes(r)),
];

export function emptyMeta(): MistakeMeta {
  return {
    student: '',
    subject: '',
    grade: '',
    qtype: '',
    chapter: '',
    knowledge: [],
    source: '',
    exam: '',
    reasons: [],
    difficulty: 0,
  };
}

export function defaultMeta(
  settings: MnemeSettings,
  remembered?: Partial<MistakeMeta>,
): MistakeMeta {
  return {
    ...emptyMeta(),
    student: settings.currentStudent,
    subject: remembered?.subject || settings.subjects[0] || '',
    grade: remembered?.grade || settings.grades[0] || '',
    qtype: remembered?.qtype || QUESTION_TYPES[0].label,
    chapter: remembered?.chapter || '',
    source: remembered?.source || '',
    exam: remembered?.exam || '',
    difficulty: 3,
  };
}
