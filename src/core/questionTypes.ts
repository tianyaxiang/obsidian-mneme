/**
 * Common exam question types. Add an entry to support a new one; the dialogs, filters and papers
 * read this list. `space` is the working space a paper leaves under the question, in lines.
 */
export interface QuestionType {
  label: string;
  space: number;
  /** Written after the question on a paper, e.g. the bracket a choice is filled into. */
  mark?: string;
}

export const QUESTION_TYPES: QuestionType[] = [
  { label: '单选题', space: 0, mark: '（　　）' },
  { label: '多选题', space: 0, mark: '（　　）' },
  { label: '判断题', space: 0, mark: '（　　）' },
  { label: '填空题', space: 1 },
  { label: '计算题', space: 6 },
  { label: '解答题', space: 8 },
  { label: '证明题', space: 8 },
  { label: '实验题', space: 5 },
  { label: '作图题', space: 6 },
  { label: '简答题', space: 4 },
  { label: '材料分析题', space: 6 },
  { label: '阅读理解', space: 2 },
  { label: '完形填空', space: 1 },
  { label: '写作', space: 15 },
];

/** For notes without a type, or with one not in the list. */
export const OTHER_TYPE: QuestionType = { label: '其他', space: 4 };

export function questionType(label: string): QuestionType {
  return (
    QUESTION_TYPES.find((type) => type.label === label) ?? {
      ...OTHER_TYPE,
      label: label || OTHER_TYPE.label,
    }
  );
}

/** Exam order: types in list order, unknown ones after. */
export function typeRank(label: string): number {
  const index = QUESTION_TYPES.findIndex((type) => type.label === label);
  return index < 0 ? QUESTION_TYPES.length : index;
}
