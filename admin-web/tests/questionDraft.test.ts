import assert from 'node:assert/strict';
import test from 'node:test';
import { DraftProblem, nextOptionLabel, questionDraft, questionPayload, readingDraft } from '../src/components/workspace/questionDraft';
import type { QuestionRow } from '../src/components/workspace/types';

function row(changes: Partial<QuestionRow> = {}): QuestionRow {
  return {
    id: 'q1', bankId: 'unit', bank: { id: 'unit', name: '单元', subjectId: 's', subject: { name: '科目' } },
    type: 'single', stem: '选出正确答案', score: 1.5, answerJson: ['A'], isActive: true,
    options: [{ label: 'A', content: '北京' }, { label: 'B', content: '上海' }],
    ...changes
  };
}

test('option edits keep the answer attached to its option without mutating the source', () => {
  const source = row();
  const draft = questionDraft(source);
  draft.options[0].label = 'C';
  assert.equal(source.options[0].label, 'A');
  assert.equal(nextOptionLabel(draft.options), 'A');
  const body = questionPayload(draft, 'unit');
  assert.ok('answer' in body);
  assert.deepEqual(body.answer, ['C']);
  assert.equal(body.score, 1.5);
  draft.options[1].correct = true;
  assert.throws(() => questionPayload(draft, 'unit'), DraftProblem);
  draft.type = 'multiple';
  const multiple = questionPayload(draft, 'unit');
  assert.ok('answer' in multiple);
  assert.deepEqual(multiple.answer, ['C', 'B']);
});

test('selected placeholders and duplicate labels must be fixed before submission', () => {
  const draft = questionDraft(row());
  draft.options[1].label = 'A';
  assert.throws(() => questionPayload(draft, 'unit'), { field: 'key-1' });
  draft.options[0].content = '';
  assert.throws(() => questionPayload(draft, 'unit'), { field: 'option-0' });
});

test('legacy true and false answers are stored as canonical A and B values', () => {
  for (const [legacy, key] of [['正确', 'A'], ['FALSE', 'B'], ['yes', 'A'], ['错', 'B']]) {
    const draft = questionDraft(row({ type: 'judge', answerJson: [legacy] }));
    const payload = questionPayload(draft, 'unit');
    assert.ok('answer' in payload);
    assert.deepEqual(payload.answer, [key]);
  }
});

test('synonyms and individual blank positions are separate and incomplete blanks are never collapsed', () => {
  const source = row({ type: 'fill', typeLabel: '词汇填空', answerJson: ['a', 'alpha'] });
  const draft = questionDraft(source);
  const one = questionPayload(draft, 'unit', source);
  assert.ok('answer' in one);
  assert.deepEqual(one.answer, ['a', 'alpha']);
  assert.equal(one.typeLabel, '词汇填空');
  draft.blanks.push([''], ['b']);
  assert.throws(() => questionPayload(draft, 'unit'), { field: 'blank-1-0' });
  draft.blanks[1] = ['example'];
  const many = questionPayload(draft, 'unit');
  assert.ok('answer' in many);
  assert.deepEqual(many.answer, [['a', 'alpha'], ['example'], ['b']]);
});

test('short answers preserve multiline text, trim outer whitespace and drop previous choice options', () => {
  const draft = questionDraft(row());
  draft.type = 'short';
  const reference = 'Ac、DC\n\n  A/B。';
  for (const invalid of ['', '  \n', 'a'.repeat(5001)]) {
    draft.reference = invalid;
    assert.throws(() => questionPayload(draft, 'unit'), { field: 'reference' });
  }
  draft.reference = '  ' + reference + '\n';
  draft.explanation = '逐项对照';
  const result = questionPayload(draft, 'unit');
  assert.ok('answer' in result);
  assert.deepEqual(result.answer, [reference]);
  assert.equal(result.explanation, draft.explanation);
  assert.deepEqual(result.options, []);
  const edited = questionDraft(row({ type: 'short', answerJson: result.answer, options: [] }));
  assert.equal(edited.reference, reference);
  edited.reference = '新'.repeat(5000);
  const update = questionPayload(edited, 'unit');
  assert.ok('answer' in update);
  assert.deepEqual(update.answer, [edited.reference]);
});

test('reading edits retain all sibling ids, locate validation errors and allow new subquestions', () => {
  const source = row({ type: 'reading', rawJson: { passageId: 'article', readingPassage: 'Text', readingQuestion: 'Q1' } });
  const draft = questionDraft(source);
  draft.reading.push(readingDraft({ ...source, id: 'q2' }), readingDraft());
  assert.throws(() => questionPayload(draft, 'unit'), { field: 'reading-stem', itemIndex: 2 });
  draft.reading[2] = { ...readingDraft(source), id: undefined, readingQuestion: 'Q3' };
  const body = questionPayload(draft, 'unit');
  assert.ok('questions' in body);
  assert.equal(body.passageId, 'article');
  assert.deepEqual(body.questions.map(item => item.id), ['q1', 'q2', undefined]);
  assert.equal(body.questions[2].answer, 'A');
});

test('Python keeps the custom label, Markdown indentation and explanation', () => {
  const markdown = '## 答案\n\n```python\nif True:\n    print(3)\n```';
  const draft = questionDraft(row({ type: 'python', typeLabel: '程序设计', answerJson: [markdown], explanation: '理由' }));
  const body = questionPayload(draft, 'unit');
  assert.ok('answer' in body);
  assert.equal(body.typeLabel, '程序设计');
  assert.deepEqual(body.answer, [markdown]);
  assert.equal(body.explanation, '理由');
});
