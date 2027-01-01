import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { checkPassages, decodeBankJson, maxImportBytes, parseBankJson, validateBankFile } from '../skills/qanda-import/scripts/format.js';

const target = { subjectId: 's', bankId: 'b' };
const validate = (...questions: unknown[]) => validateBankFile({ questions }, target);
const judge = { type: 'judge', question: '地球是行星。', answer: ['A'] };
const fill = { type: 'fill', question: '秋天和冬天', blanks: [{ answer: ['autumn', 'fall'] }, { answer: ['winter'] }] };
const options = [{ key: 'A', text: 'red' }, { key: 'B', text: 'blue' }];
const reading = { type: 'reading', question: '阅读原文', passageId: 'hat', readingPassage: 'A red hat.',
  readingQuestion: 'Which color?', options, answer: ['A'] };

test('the shared example and individual bundled banks pass the strict offline contract', () => {
  const example = new URL('../skills/qanda-import/references/example.json', import.meta.url);
  const { questions } = validateBankFile(parseBankJson(readFileSync(example, 'utf8')));
  assert.deepEqual(new Set(questions.map(q => q.type)), new Set(['single', 'multiple', 'judge', 'fill', 'short', 'reading']));
  const dir = new URL('../../../question-banks/', import.meta.url);
  const names = new Map(readdirSync(dir).map(name =>
    [name.replace(/#U([0-9a-f]{4})/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16))), name]));
  const { subjects } = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
  for (const subject of subjects) {
    for (const unit of subject.units) {
      const filename = names.get(unit.file);
      assert.ok(filename, unit.file);
      const file = validateBankFile(parseBankJson(readFileSync(new URL(encodeURIComponent(filename), dir), 'utf8')));
      assert.equal(file.subject?.name, subject.name);
      assert.equal(file.unit?.name, unit.name);
      assert.equal(file.questions.length, unit.questionCount);
    }
  }
});

test('raw JSON rejects duplicate fields including escaped names, but allows separate objects and quoted data', () => {
  assert.throws(() => parseBankJson(String.raw`{"answer":["A"],"\u0061nswer":["B"]}`), /answer.*重复/);
  const value = [{ text: '{"x":1, "x":2}', nested: { text: '{}' } }, { text: '":' }];
  assert.deepEqual(parseBankJson(JSON.stringify(value)), value);
  assert.throws(() => decodeBankJson(Uint8Array.of(34, 255, 34)), /UTF-8/);
  assert.throws(() => parseBankJson(' '.repeat(maxImportBytes) + '{}'), /5 MB/);
});

test('only selected destinations may omit the corresponding metadata', () => {
  const file = { questions: [judge] };
  assert.throws(() => validateBankFile(file), /subject.name/);
  assert.throws(() => validateBankFile(file, { subjectId: 's' }), /unit.name/);
  assert.throws(() => validateBankFile(file, { bankId: 'b' }), /科目/);
  for (const invalid of [
    [judge], judge, { data: file }, { ...file, version: '1' }, { ...file, meta: {} },
    { ...file, unit: { name: '库', id: '1'.repeat(101) } }, { ...file, subject: { name: 123 } }
  ]) assert.throws(() => validateBankFile(invalid, target));
  assert.equal(validateBankFile(file, target), file);
});

test('invalid gradeable rows fail at the source instead of receiving guessed defaults', () => {
  for (const row of [
    null, { ...judge, question: 1 }, { ...judge, options }, { ...judge, answer: ['正确'] },
    { ...judge, answer: ['B', 'A'] }, { ...judge, score: true }, { ...judge, score: '2' },
    { ...judge, type: 'true' }, { ...judge, tags: [{}] }, { ...judge, analysis: 'ignored' },
    { ...judge, question: '题'.repeat(21846) }, { ...judge, explanation: 'a'.repeat(20001) },
    { ...judge, type: 'multiple', options }, { ...judge, type: 'single', options: [null, options[1]] },
    { ...reading, answer: 'A' }, { ...reading, answer: ['B', 'A'] }, { ...reading, answer: ['C'] },
    { ...reading, options: [options[0], options[0]] }, { ...reading, options: [options[0], { key: 'b', text: 'B' }] },
    { ...reading, options: [{ ...options[0], keyLabel: 'A' }, options[1]] }
  ]) assert.throws(() => validate(fill, row), /第 2 题/);
  assert.doesNotThrow(() => validate({ ...judge, score: 0, question: '题'.repeat(21845) }));
});

test('fill answers keep blank positions and synonyms, with no coercion or top-level answer', () => {
  assert.deepEqual(validate(fill).questions[0], fill);
  for (const invalid of [
    { ...fill, type: '填空' }, { ...fill, question: undefined }, { ...fill, answer: ['fall'] },
    { ...fill, options }, { ...fill, blanks: [] }, { ...fill, blanks: [null] },
    { ...fill, blanks: [{ answer: ['cat'], pronunciation: 'cat' }] },
    { ...fill, blanks: Array(21).fill({ answer: ['x'] }) },
    { ...fill, blanks: [{ answer: ['a'.repeat(2500), 'b'.repeat(2500)] }, { answer: ['two'] }] }
  ]) assert.throws(() => validate(invalid));
  for (const answer of [[null], [{}], [1], [['first']], [''], ['a', 'a'], 'a', ['x'.repeat(5001)]]) {
    assert.throws(() => validate({ ...fill, blanks: [{ answer }] }), /answer/);
  }
});

test('short answers require a single text reference with no choices or blanks', () => {
  const short = { type: 'short', question: '简述原因', answer: 'AC\n  第一项，A/B。', explanation: '注意这两个要点' };
  assert.deepEqual(validate(short).questions[0], short);
  assert.doesNotThrow(() => validate({ ...short, answer: '字'.repeat(5000) }));
  for (const answer of [undefined, 1, null, [], ['AC'], { text: 'Text' }, '\n  ', '字'.repeat(5001)]) {
    assert.throws(() => validate({ ...short, answer }), /参考答案 answer/);
  }
  assert.throws(() => validate({ ...short, options }), /options/);
  assert.throws(() => validate({ ...short, blanks: fill.blanks }), /blanks/);
});

test('content matching distinguishes types, stable IDs and passage subquestions', () => {
  assert.doesNotThrow(() => validate(judge, { ...fill, question: judge.question }));
  assert.doesNotThrow(() => validate({ ...judge, id: 'a' }, { ...judge, id: 'b' }));
  assert.throws(() => validate({ ...judge, id: 'a' }, { ...fill, id: 'a' }), /id 重复/);
  assert.throws(() => validate(judge, { ...judge, id: 'b' }), /重复题目/);
  const sibling = { ...reading, readingQuestion: 'Pick a color.' };
  assert.doesNotThrow(() => validate(reading, sibling));
  for (const change of [{ score: 1 }, { question: '总题干' }, { readingPassage: 'Other story.' }]) {
    assert.throws(() => validate(reading, { ...sibling, ...change }), /passageId/);
  }
  assert.throws(() => checkPassages(Array(101).fill(reading)), /100/);
});

test('all selectable options fit a practice record and passage IDs remain distinct on the answer sheet', () => {
  const options = Array.from({ length: 21 }, (_, i) => ({ key: String.fromCharCode(65 + i), text: String(i) }));
  const multiple = { type: 'multiple', question: '多选题', options, answer: ['A', 'B'] };
  assert.throws(() => validate(multiple), /20 个选项/);
  assert.doesNotThrow(() => validate({ ...multiple, options: options.slice(0, 20) }));
  assert.throws(() => validate({ ...reading, passageId: 'p  1' }), /passageId/);
  assert.throws(() => validate({ ...reading, passageId: 'p\n1' }), /passageId/);
});

test('document import is opt-in for the app and always excluded by the skill', () => {
  for (const type of ['python', 'markdown']) {
    const input = { questions: [{ type, question: '程序', answer: ['    code\n'] }] };
    assert.throws(() => validateBankFile(input, target), /type/);
    assert.equal(validateBankFile(input, target, true), input);
  }
});
