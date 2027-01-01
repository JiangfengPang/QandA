import { isMultiFillAnswer, toMultiFillAnswers, toSingleFillAnswers } from '../../utils/fillAnswers';
import { maxShortAnswerLength } from '../../../../server/src/skills/qanda-import/scripts/format';
import { documentBody, documentLabel, type QuestionRow, type QuestionType } from './types';

export { maxShortAnswerLength };
export type OptionDraft = { label: string; content: string; correct: boolean };
export type ReadingDraft = {
  id?: string;
  readingQuestion: string;
  options: OptionDraft[];
  explanation: string;
};

export class DraftProblem extends Error {
  constructor(public field: string, message: string, public itemIndex?: number) {
    super(itemIndex === undefined ? message : `第 ${itemIndex + 1} 道小题，${message}`);
  }
}

function optionsFor(row?: QuestionRow): OptionDraft[] {
  if (!row?.options.length) return ['A', 'B', 'C', 'D'].map(label => ({ label, content: '', correct: false }));
  const answers = new Set(row.answerJson.flat().map(String));
  return row.options.map(({ label, content }) => ({ label, content, correct: answers.has(label) }));
}

export function nextOptionLabel(options: OptionDraft[]) {
  const used = new Set(options.map(option => option.label.trim().toUpperCase()));
  for (let i = 0; ; i++) {
    const label = i < 26 ? String.fromCharCode(65 + i) : String(i + 1);
    if (!used.has(label)) return label;
  }
}

export function readingDraft(row?: QuestionRow): ReadingDraft {
  return {
    id: row?.id,
    readingQuestion: String(row?.rawJson?.readingQuestion ?? ''),
    options: optionsFor(row),
    explanation: row?.explanation ?? ''
  };
}

function judgeKey(value: unknown) {
  const text = String(value ?? '').trim().toLowerCase();
  if (['a', 'true', 't', '1', 'yes', 'y', 'right', 'correct', '正确', '对', '是'].includes(text)) return 'A';
  if (['b', 'false', 'f', '0', 'no', 'n', 'wrong', 'incorrect', '错误', '错', '否'].includes(text)) return 'B';
  return '';
}

export function questionDraft(row?: QuestionRow) {
  const type: QuestionType = row?.type ?? 'single';
  // A flat list represents synonyms for the same blank. Only nested lists have separate positions.
  const answers = type === 'fill' ? row?.answerJson : undefined;
  const blanks = isMultiFillAnswer(answers) ? toMultiFillAnswers(answers) : [toSingleFillAnswers(answers)];
  return {
    type,
    stem: row?.stem ?? '',
    score: (row?.score ?? 0) as number | '',
    explanation: row?.explanation ?? '',
    options: optionsFor(type === 'single' || type === 'multiple' ? row : undefined),
    judge: type === 'judge' ? judgeKey(row?.answerJson[0]) : '',
    reference: row?.type === 'short' && typeof row.answerJson[0] === 'string' ? row.answerJson[0] : '',
    blanks: blanks[0]?.length ? blanks : [['']],
    typeLabel: type === 'python' ? documentLabel(row?.typeLabel) : '',
    markdown: row?.type === 'python' ? documentBody(row) : '',
    passageId: String(row?.rawJson?.passageId ?? '').trim() || `passage-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    passage: String(row?.rawJson?.readingPassage ?? ''),
    reading: [readingDraft(type === 'reading' ? row : undefined)]
  };
}

export type QuestionDraft = ReturnType<typeof questionDraft>;

function choicePayload(rows: OptionDraft[], multiple: boolean, itemIndex?: number) {
  const options: { label: string; content: string }[] = [];
  const answer: string[] = [];
  const labels = new Set<string>();
  rows.forEach(({ label, content, correct }, i) => {
    if (!content.trim()) {
      if (correct) throw new DraftProblem(`option-${i}`, '请填写选为正确答案的选项内容', itemIndex);
      return;
    }
    label = label.trim();
    if (!label) throw new DraftProblem(`key-${i}`, '请填写选项标识', itemIndex);
    if (labels.has(label)) throw new DraftProblem(`key-${i}`, '选项标识不能重复', itemIndex);
    labels.add(label);
    options.push({ label, content });
    if (correct) answer.push(label);
  });
  if (options.length < 2) {
    const empty = rows.findIndex(row => !row.content.trim());
    throw new DraftProblem(`option-${Math.max(empty, 0)}`, '请至少填写两个选项', itemIndex);
  }
  if (!answer.length) throw new DraftProblem('correct-0', '请选择正确答案', itemIndex);
  if (!multiple && answer.length > 1) throw new DraftProblem('correct-0', '只能选择一个正确答案', itemIndex);
  if (multiple && answer.length > 20) throw new DraftProblem('correct-0', '最多选择 20 个正确答案');
  return { options, answer };
}

export function questionPayload(draft: QuestionDraft, bankId: string, original?: QuestionRow) {
  const { type, score, explanation } = draft;
  const stem = draft.stem.trim();
  if (!stem) throw new DraftProblem('stem', type === 'python' ? '请输入文档标题' : type === 'reading' ? '请输入总题干' : '请输入题干');
  if (score === '' || !Number.isFinite(score) || score < 0 || score > 10000) {
    throw new DraftProblem('score', '分值应在 0 到 10000 之间');
  }
  const basic = { bankId, stem, score };
  if (type === 'reading') {
    const readingPassage = draft.passage.trim();
    if (!readingPassage) throw new DraftProblem('passage', '请输入阅读原文');
    const questions = draft.reading.map(({ id, readingQuestion, options, explanation }, index) => {
      if (!readingQuestion.trim()) throw new DraftProblem('reading-stem', '请输入题干', index);
      const choice = choicePayload(options, false, index);
      return { id, readingQuestion: readingQuestion.trim(), answer: choice.answer[0], options: choice.options, explanation };
    });
    return { ...basic, passageId: draft.passageId, readingPassage, questions };
  }
  const typeLabel = original?.type === type ? original.typeLabel ?? '' : '';
  const question = { ...basic, type, typeLabel, explanation };
  if (type === 'python') {
    if (!draft.markdown.trim()) throw new DraftProblem('markdown', '请输入文档正文');
    if (draft.markdown.length > 100000) throw new DraftProblem('markdown', '正文不能超过 100,000 个字符');
    return { ...question, typeLabel: documentLabel(draft.typeLabel), answer: [draft.markdown], options: [] };
  }
  if (type === 'short') {
    const reference = draft.reference.trim();
    if (!reference) throw new DraftProblem('reference', '请输入参考答案');
    if (reference.length > maxShortAnswerLength) throw new DraftProblem('reference', `参考答案不能超过 ${maxShortAnswerLength} 个字符`);
    return { ...question, answer: [reference], options: [] };
  }
  if (type === 'fill') {
    const groups = draft.blanks.map((values, index) => {
      const answers = values.map(value => value.trim()).filter(Boolean);
      if (!answers.length) throw new DraftProblem(`blank-${index}-0`, `请填写第 ${index + 1} 空的答案`);
      return answers;
    });
    return { ...question, answer: groups.length === 1 ? groups[0] : groups, options: [] };
  }
  if (type === 'judge') {
    if (!draft.judge) throw new DraftProblem('judge', '请选出正确或错误');
    return { ...question, answer: [draft.judge], options: [] };
  }
  return { ...question, ...choicePayload(draft.options, type === 'multiple') };
}
