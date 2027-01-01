import type { PracticeSessionRecord } from '../types/practice';
import { getQuestionDisplayGroups } from './practiceProgress';
import { normalizeOptions, type QuestionOption } from './question';

type Question = { id: string; type: string; options?: QuestionOption[]; fillBlanks?: unknown[] };
type Records = Record<string, PracticeSessionRecord>;
export type PracticeDraft = { type: 'multiple' | 'fill' | 'short'; values: string[] };
export type PracticeDrafts = Record<string, PracticeDraft>;
// Presence means the reference was opened. An empty response is valid.
export type ReviewedShortAnswers = Record<string, string>;

export type ReviewQuestion = Question & {
  question?: string;
  stem?: string;
  readingQuestion?: string;
  readingPassage?: string;
  typeLabel?: string;
  passageId?: string;
  bankId?: string;
  answer?: string[];
  explanation?: string;
};

// Keep the same question numbers as the answer sheet, even when filtering or skipping documents.
export function practiceReviewItems(questions: ReviewQuestion[], records: Records, shortAnswers: ReviewedShortAnswers = {}) {
  const numbers: string[] = [];
  for (const group of getQuestionDisplayGroups(questions)) {
    group.indices.forEach((index, subIndex) => {
      numbers[index] = group.indices.length > 1 ? group.number + '.' + (subIndex + 1) : String(group.number);
    });
  }
  return questions.flatMap((question, index) => {
    if (question.type === 'python') return [];
    const record = question.type === 'short' ? undefined : records[question.id];
    const reviewed = question.type === 'short' && Object.hasOwn(shortAnswers, question.id);
    const status = reviewed ? 'reviewed' : !record ? 'unanswered' : record.correct ? 'correct' : 'wrong';
    const stem = (question.type === 'reading' && question.readingQuestion) || question.question || question.stem || '';
    return [{ index, number: numbers[index], question, stem, record, status } as const];
  });
}

// 简答题查看后计入本轮进度，正确率只按已判分题目计算。
export function practiceRunStats(questions: Question[], records: Records, shortAnswers: ReviewedShortAnswers = {}) {
  let correct = 0;
  let wrong = 0;
  let reviewed = 0;
  let shortCount = 0;
  let seconds = 0;
  const unanswered: number[] = [];
  const mistakes: number[] = [];
  questions.forEach(({ id, type }, index) => {
    if (type === 'python') return;
    if (type === 'short') {
      shortCount++;
      if (Object.hasOwn(shortAnswers, id)) reviewed++;
      else unanswered.push(index);
      return;
    }
    const record = records[id];
    if (!record) {
      unanswered.push(index);
      return;
    }
    seconds += record.durationSeconds ?? 0;
    if (record.correct) correct++;
    else {
      wrong++;
      mistakes.push(index);
    }
  });
  const graded = correct + wrong;
  const answered = graded + reviewed;
  const total = answered + unanswered.length;
  const accuracy = graded ? Number((100 * correct / graded).toFixed(2)) : null;
  return { correct, wrong, seconds, reviewed, shortCount, answered, total, accuracy, unanswered, mistakes };
}

export function isPerfectChapter(stats: ReturnType<typeof practiceRunStats>, fullChapter: boolean) {
  return fullChapter && stats.correct > 0 && stats.wrong === 0 && stats.unanswered.length === 0;
}

// Drafts never enter the server's graded sessionRecords or pending answer queue.
export function writeDrafts(key: string, sessionId: string, drafts: PracticeDrafts) {
  if (!key || !sessionId) return false;
  try {
    const storageKey = key + ':drafts';
    if (Object.keys(drafts).length) localStorage.setItem(storageKey, JSON.stringify({ sessionId, drafts }));
    else localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

export function readDrafts(key: string, sessionId: string, questions: Question[], records: Records, shortAnswers: ReviewedShortAnswers = {}): PracticeDrafts {
  const drafts: PracticeDrafts = {};
  if (!key || !sessionId) return drafts;
  try {
    const saved = JSON.parse(localStorage.getItem(key + ':drafts') || 'null');
    if (saved?.sessionId !== sessionId) return drafts;
    for (const { id, type, options, fillBlanks } of questions) {
      if (records[id] || (type !== 'multiple' && type !== 'fill' && type !== 'short')) continue;
      const draft = saved.drafts?.[id];
      if (draft?.type !== type || !Array.isArray(draft.values)
        || !draft.values.every((item: unknown) => typeof item === 'string')) continue;
      if (type === 'short') {
        const text = draft.values[0];
        if (!Object.hasOwn(shortAnswers, id) && text?.trim() && text.length <= 5000) drafts[id] = { type, values: [text] };
        continue;
      }
      // Options and blanks may have changed in the editor since this device saved the draft.
      const values: string[] = type === 'multiple'
        ? normalizeOptions(options || []).map(option => option.key).filter(key => draft.values.includes(key))
        : draft.values.slice(0, fillBlanks?.length || 1);
      if (values.some(value => value.trim())) drafts[id] = { type, values };
    }
  } catch {
    // Storage may be unavailable. In-memory answers still work.
  }
  return drafts;
}
