export type BankNode = {
  id: string;
  legacyId?: string | null;
  subjectId: string;
  name: string;
  description?: string | null;
  sortOrder?: number;
  isActive: boolean;
  questionCount: number;
  createdAt?: string;
  updatedAt?: string;
};

export type SubjectNode = {
  id: string;
  legacyId?: string | null;
  name: string;
  description?: string | null;
  color?: string | null;
  sortOrder?: number;
  isActive: boolean;
  bankCount: number;
  banks: BankNode[];
  createdAt?: string;
  updatedAt?: string;
};

export const questionTypes = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  fill: '填空题',
  short: '简答题',
  python: 'Markdown 文档',
  reading: '阅读理解'
} as const;

export type QuestionType = keyof typeof questionTypes;

// Historical rows can have the old default stored as an explicit label.
export function documentLabel(label?: string | null) {
  const value = label?.trim() || '';
  return /^python\s*题$/i.test(value) ? '' : value;
}

// Older questions can contain more than one Markdown block.
export function documentBody(row: Pick<QuestionRow, 'answerJson'>) {
  return row.answerJson.filter(value => typeof value === 'string' && value.trim()).join('\n\n');
}

export function questionLabel(row: QuestionRow) {
  const custom = row.type === 'python' ? documentLabel(row.typeLabel) : row.typeLabel;
  return custom || questionTypes[row.type] || row.type;
}

export type QuestionRow = {
  id: string;
  bankId: string;
  type: QuestionType;
  typeLabel?: string | null;
  difficulty?: string | null;
  stem: string;
  score: number;
  options: Array<{ label: string; content: string; isCorrect?: boolean }>;
  answerJson: string[] | string[][];
  rawJson?: Record<string, unknown> | null;
  explanation?: string | null;
  isActive: boolean;
  updatedAt?: string;
  bank: { id: string; name: string; subjectId: string; subject: { name: string } };
};
