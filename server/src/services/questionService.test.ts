import assert from 'node:assert/strict';
import test from 'node:test';
import { isFillAnswerCorrect } from '../utils/answer.js';
import { formatQuestion } from './questionService.js';

const blank = {
  id: 'noun', label: '名词', prompt: '写出名词', answer: ['color'],
  pronunciation: { text: 'color', lang: 'en-US', phonetic: 'ˈkʌlər' }
};

test('editing imported synonyms updates the student answer and preserves pronunciation and prompts', () => {
  const answerJson = ['color', 'colour'];
  const question = formatQuestion({ type: 'fill', answerJson, rawJson: { blanks: [blank] } });
  assert.equal(isFillAnswerCorrect(['colour'], answerJson), true);
  assert.deepEqual(question.answer, answerJson);
  assert.deepEqual(question.fillBlanks, [{ ...blank, answer: answerJson }]);
});

test('added and removed blanks follow the answers used by the grader', () => {
  const rawJson = { blanks: [blank, { answer: ['old'] }] };
  const added = formatQuestion({ type: 'fill', answerJson: [['color'], ['colored', 'coloured'], ['blue']], rawJson });
  assert.deepEqual(added.answer, ['color', 'colored / coloured', 'blue']);
  assert.deepEqual(added.fillBlanks?.[2].answer, ['blue']);
  const removed = formatQuestion({ type: 'fill', answerJson: ['color'], rawJson });
  assert.deepEqual(removed.answer, ['color']);
  assert.deepEqual(removed.fillBlanks, [blank]);
});

test('removing a preceding blank keeps the remaining prompt and pronunciation', () => {
  const repeated = { ...blank, id: 'second', label: '名词二' };
  const rawJson = { blanks: [{ answer: ['one'] }, blank, repeated] };
  const removed = formatQuestion({ type: 'fill', answerJson: [['color'], ['color']], rawJson });
  assert.deepEqual(removed.fillBlanks, [blank, repeated]);
});

test('replacing a spoken answer reads the new word and preserves the language', () => {
  const question = formatQuestion({ type: 'fill', answerJson: ['blue'], rawJson: { blanks: [blank] } });
  assert.deepEqual(question.fillBlanks?.[0].pronunciation, { text: 'blue', lang: 'en-US' });
});

test('older imports without an answerJson retain their answer and metadata', () => {
  const row = formatQuestion({ type: 'fill', rawJson: { blanks: [blank] } });
  assert.deepEqual(row.fillBlanks, [blank]);
  assert.deepEqual(row.answer, ['color']);
});

test('Markdown documents preserve non-objective body text, images and the original custom label', () => {
  const body = '    example()\n\n![示意图](/uploads/markdown/image.png)\n\n- 列表\n  - 子项\n';
  const doc = formatQuestion({ type: 'python', typeLabel: '课件', stem: '实验记录', answerJson: [body] });
  assert.equal(doc.typeLabel, '课件');
  assert.equal(doc.stem, '实验记录');
  assert.deepEqual(doc.answer, [body]);
});

test('short answers preserve reference prose and favorites without exposing grades from a previous question type', () => {
  for (const reference of ['AC', 'AC 对应于交流电。\n\n  DC 对应于直流电。']) {
    const question = formatQuestion({
      type: 'short', stem: '解释术语', answerJson: [reference], explanation: '补充说明',
      answers: [{ selectedJson: ['B'], createdAt: new Date() }], wrongs: [{ wrongCount: 3 }], favorites: [{}]
    }, 'student');
    assert.deepEqual(question.answer, [reference]);
    assert.equal(question.explanation, '补充说明');
    assert.equal(question.favorite, true);
    assert.equal(question.wrongCount, 0);
    assert.equal(question.userAnswer, undefined);
    assert.equal(question.lastAnsweredAt, undefined);
  }
});
