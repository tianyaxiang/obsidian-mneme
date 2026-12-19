import type { PaperItem, PaperOptions } from './paper';
import { questionType } from './questionTypes';
import { numberedLines } from './text';

/** Where a paper puts its answers. Add a layout to ANSWER_LAYOUTS; buildPaper needs no change. */
export interface AnswerLayout {
  label: string;
  /** Lines written after a question. */
  afterQuestion(item: PaperItem, number: number, options: PaperOptions): string[];
  /** Lines written after every question. */
  afterPaper(items: { item: PaperItem; number: number }[], options: PaperOptions): string[];
}

export function answerText(item: PaperItem, options: PaperOptions): string {
  const parts = [item.sections.answer || '（未填写答案）'];
  if (options.includeAnalysis && item.sections.analysis) {
    parts.push(`**解析：** ${item.sections.analysis}`);
  }
  return parts.join('\n\n');
}

/** Lines of working space under a question: its type's default, or the paper's fixed amount. */
export function spaceFor(item: PaperItem, options: PaperOptions): number {
  return options.spaceByType ? questionType(item.mistake.qtype).space : options.answerSpace;
}

const workingSpace = (lines: number) =>
  lines > 0
    ? [`<div class="mneme-space" style="height: ${(lines * 1.6).toFixed(1)}em"></div>`, '']
    : [];

const none: AnswerLayout = {
  label: '不附答案',
  afterQuestion: (item, _number, options) => workingSpace(spaceFor(item, options)),
  afterPaper: () => [],
};

const inline: AnswerLayout = {
  label: '答案紧跟题目（可折叠）',
  afterQuestion: (item, _number, options) => [
    '> [!note]- 答案',
    ...answerText(item, options)
      .split('\n')
      .map((line) => `> ${line}`),
    '',
  ],
  afterPaper: () => [],
};

const end: AnswerLayout = {
  label: '答案附在卷末（另起一页）',
  afterQuestion: (item, number, options) => none.afterQuestion(item, number, options),
  afterPaper: (items, options) =>
    items.length
      ? [
          '<div class="mneme-page-break"></div>',
          '',
          '## 参考答案',
          '',
          ...items.flatMap(({ item, number }) =>
            numberedLines(`**${number}.** `, answerText(item, options)),
          ),
        ]
      : [],
};

/** 错题本: a study sheet, not a test: each question with the wrong answer, the answer and the lesson. */
const notebook: AnswerLayout = {
  label: '错题本（附错解、答案、解析与反思）',
  afterQuestion: (item, _number, options) => {
    const { wrong, answer, analysis, reflection } = item.sections;
    const block = (title: string, text: string) =>
      text ? [`<div class="mneme-notebook-title">${title}</div>`, '', text, ''] : [];
    return [
      ...block(
        `我的错解${item.mistake.reasons.length ? `（${item.mistake.reasons.join('、')}）` : ''}`,
        wrong,
      ),
      ...block('正确答案', answer || '（未填写答案）'),
      ...(options.includeAnalysis ? block('解析', analysis) : []),
      ...block('反思', reflection),
    ];
  },
  afterPaper: () => [],
};

export const ANSWER_LAYOUTS = { none, inline, end, notebook } satisfies Record<
  string,
  AnswerLayout
>;
