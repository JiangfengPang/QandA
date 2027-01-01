import { normalizeAnswer } from './answer';
import { judgeAnswerKey } from './question';

/** Classify choices for display only. The submitted record owns the grade. */
export function choiceFeedback(type: string, selected: string[], answer: string[]) {
  const keys = (values: string[]) => normalizeAnswer(type === 'judge' ? values.map(judgeAnswerKey) : values);
  const chosen = keys(selected);
  const official = keys(answer);
  return {
    correct: chosen.filter(key => official.includes(key)),
    wrong: chosen.filter(key => !official.includes(key)),
    missed: official.filter(key => !chosen.includes(key))
  };
}
