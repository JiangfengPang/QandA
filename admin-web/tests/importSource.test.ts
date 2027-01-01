import assert from 'node:assert/strict';
import test from 'node:test';
import { assertImportSize, importExample, maxImportBytes, prepareImport } from '../src/components/workspace/importSource';

const question = { type: 'judge', question: '地球绕太阳公转', answer: ['A'] };
const payload = { questions: [question] };

test('selected destinations allow omitted names and leave the file payload untouched', () => {
  const prepared = prepareImport(JSON.stringify(payload), 'subject', 'bank');
  assert.deepEqual(prepared.body, { payload, subjectId: 'subject', bankId: 'bank' });
  assert.deepEqual(prepared.examples, [{ title: question.question, type: '判断题' }]);
  const withUnit = { unit: { name: '天文' }, ...payload };
  assert.equal(prepareImport(JSON.stringify(withUnit), 'subject', '').bankName, '天文');
});

test('only an object with a non-empty questions array is accepted, even for a single question', () => {
  for (const value of [{ data: payload }, [question], question, { questions: [] }, null, { ...payload, version: 2 }]) {
    assert.throws(() => prepareImport(JSON.stringify(value), 'subject', 'bank'));
  }
});

test('the shared example covers six question types, creates a destination and accepts a UTF-8 BOM', () => {
  const { body, subjectName, bankName } = prepareImport('\uFEFF' + importExample, '', '');
  const source = JSON.parse(importExample);
  assert.deepEqual(JSON.parse(JSON.stringify(body)), { payload: source });
  assert.equal(subjectName, source.subject.name);
  assert.equal(bankName, source.unit.name);
  const questions: Record<string, unknown>[] = source.questions;
  assert.deepEqual(new Set(questions.map(row => row.type)), new Set(['single', 'multiple', 'judge', 'fill', 'short', 'reading']));
  assert.ok(questions.every(row => !Object.hasOwn(row, 'id')));
  const reading = questions.find(row => row.type === 'reading')!;
  const single = prepareImport(JSON.stringify({ questions: [reading] }), 'subject', 'bank');
  assert.deepEqual(single.examples, [{ type: '阅读理解', title: reading.readingQuestion }]);
  const short = questions.find(row => row.type === 'short')!;
  const prepared = prepareImport(JSON.stringify({ questions: [short] }), 'subject', 'bank');
  assert.deepEqual(prepared.examples, [{ type: '简答题', title: short.question }]);
  assert.deepEqual(prepared.body.payload, { questions: [short] });
});

test('missing destinations and invalid syntax are rejected before preview', () => {
  const source = JSON.stringify(payload);
  assert.throws(() => prepareImport(source, '', ''), /subject\.name/);
  assert.throws(() => prepareImport(source, 'subject', ''), /unit\.name/);
  assert.throws(() => prepareImport(importExample, '', 'bank'));
  assert.throws(() => prepareImport('[{]', 'subject', 'bank'), /JSON/);
  const repeated = '{"questions":[{"type":"judge","question":"题干","answer":["A"],"answer":["B"]}]}';
  assert.throws(() => prepareImport(repeated, 'subject', 'bank'), /answer.*重复/);
});

test('preview clips only the visible titles and validates all rows, including those after the sample', () => {
  const questions = ['长'.repeat(300), '第二题', '第三题', '第四题'].map(text => ({ ...question, question: text }));
  const result = prepareImport(JSON.stringify({ questions }), 'subject', 'bank');
  assert.deepEqual(result.examples.map(row => row.title), ['长'.repeat(160), '第二题', '第三题']);
  assert.deepEqual(result.body.payload, { questions });

  const reading = JSON.parse(importExample).questions.find((row: typeof question) => row.type === 'reading');
  for (const invalid of [
    { ...question, question: undefined, stem: '别名' },
    { ...question, options: [{ key: 'A', text: '正确' }, { key: 'B', text: '错误' }] },
    { ...reading, answer: 'B' },
    { type: 'short', question: '错误的简答格式', answer: ['一项'] },
    { type: 'fill', question: '旧格式填空', answer: ['cat'] }
  ]) {
    assert.throws(() => prepareImport(JSON.stringify({ questions: [...questions, invalid] }), 'subject', 'bank'));
  }
});

test('the size limit includes UTF-8 characters and the final confirmation fields', () => {
  assert.throws(() => prepareImport(' '.repeat(maxImportBytes) + importExample, '', ''), /5 MB/);
  assert.throws(() => assertImportSize({ payload: '题'.repeat(Math.ceil(maxImportBytes / 3)) }), /5 MB/);
  const body = { payload: 'a'.repeat(maxImportBytes - 32) };
  assert.doesNotThrow(() => assertImportSize(body));
  assert.throws(() => assertImportSize({ ...body, expected: { questionCount: 1 } }), /5 MB/);
});
