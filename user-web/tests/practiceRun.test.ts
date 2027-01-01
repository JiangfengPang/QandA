import assert from 'node:assert/strict';
import test from 'node:test';
import { isPerfectChapter, practiceReviewItems, practiceRunStats, readDrafts, writeDrafts } from '../src/utils/practiceRun';
import { practiceResumeSessionRecordsFromSnapshot } from '../src/utils/practiceResume';

const graded = { correct: true, userAnswer: ['A'], answer: ['A'], explanation: '', durationSeconds: 9 };
const questions = [
  { id: 'doc', type: 'python' },
  { id: 'r1', type: 'reading' },
  { id: 'r2', type: 'reading' },
  { id: 'm', type: 'multiple', options: [{ key: 'A' }, { key: 'B' }] },
  { id: 'f', type: 'fill', fillBlanks: [{}, {}] }
];

test('progress counts graded questions, with reading subquestions and without documents', () => {
  const records = { doc: graded, r1: graded, r2: { ...graded, correct: false }, deleted: graded };
  assert.deepEqual(practiceRunStats(questions, records), {
    correct: 1, wrong: 1, reviewed: 0, shortCount: 0, answered: 2, total: 4, accuracy: 50, seconds: 18, mistakes: [2], unanswered: [3, 4]
  });
  assert.equal(practiceRunStats(questions, {}).answered, 0);
  assert.equal(practiceRunStats(questions.slice(0, 1), {}).total, 0);
});

test('short answers can be viewed without writing or grading and never count as mistakes', () => {
  const queue = ['s1', 's2', 's3'].map(id => ({ id, type: 'short' }));
  const viewed = { s1: '', s2: '第一行\nAC' };
  // An old graded record may still be present after changing the question type.
  const stale = { s3: { ...graded, correct: false } };
  assert.deepEqual(practiceRunStats(queue, stale, viewed), {
    correct: 0, wrong: 0, reviewed: 2, shortCount: 3, answered: 2, total: 3, accuracy: null,
    seconds: 0, mistakes: [], unanswered: [2]
  });
  const review = practiceReviewItems(queue, stale, viewed);
  assert.deepEqual(review.map(item => item.status), ['reviewed', 'reviewed', 'unanswered']);
  assert.ok(review.every(item => item.record === undefined));
  const mixed = practiceRunStats([...queue, questions[1], questions[2]], {
    r1: graded, r2: { ...graded, correct: false }
  }, viewed);
  assert.equal(mixed.answered, 4);
  assert.equal(mixed.accuracy, 50);
  assert.deepEqual(mixed.mistakes, [4]);
});

test('the answer sheet and review use the same accuracy over graded answers only', () => {
  const queue = Array.from({ length: 34 }, (_, index) => ({ id: String(index), type: 'single' }));
  const records = Object.fromEntries(queue.slice(0, 32).map(({ id }, index) => [id, { ...graded, correct: index < 12 }]));
  assert.equal(practiceRunStats(queue, records).accuracy, 37.5);
  assert.equal(practiceRunStats(queue, {}).accuracy, null);
  assert.equal(practiceRunStats(queue, { 0: { ...graded, correct: false } }).accuracy, 0);
});

test('review preserves the original index and reading numbers across documents and interleaved questions', () => {
  const queue = [
    questions[0],
    { ...questions[1], passageId: 'p', question: '阅读材料', readingQuestion: '第一小题' },
    { ...questions[3], stem: '多选题' },
    { ...questions[2], passageId: 'p', question: '阅读材料', readingQuestion: '第二小题' },
    questions[4]
  ];
  const wrong = { ...graded, correct: false, userAnswer: ['B'] };
  const records = { doc: graded, m: graded, r2: wrong, deleted: graded };
  const items = practiceReviewItems(queue, records);
  assert.deepEqual(items.map(({ index, number, stem, status }) => [index, number, stem, status]), [
    [1, '2.1', '第一小题', 'unanswered'],
    [2, '3', '多选题', 'correct'],
    [3, '2.2', '第二小题', 'wrong'],
    [4, '4', '', 'unanswered']
  ]);
  assert.equal(items[2].record, wrong);
  assert.equal(items[0].record, undefined);
  const stats = practiceRunStats(queue, records);
  assert.deepEqual(items.filter(item => item.status === 'unanswered').map(item => item.index), stats.unanswered);
  assert.deepEqual(items.filter(item => item.status === 'wrong').map(item => item.index), stats.mistakes);
});

test('a question converted into a document no longer restores a graded record', () => {
  const records = practiceResumeSessionRecordsFromSnapshot({
    version: 1, currentIndex: 0, questionId: 'doc', questionIds: ['doc', 'r1'],
    updatedAt: '', sessionRecords: { doc: graded, r1: graded }
  }, questions);
  assert.deepEqual(records, { r1: graded });
});

test('drafts respect the account, session, available options, blank order and submitted answers', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key)
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const drafts = {
    m: { type: 'multiple' as const, values: ['A', 'D', 'A'] },
    f: { type: 'fill' as const, values: ['', '第二空', '已删除的第三空'] }
  };
  assert.equal(writeDrafts('user:bank', 'run1', drafts), true);
  assert.deepEqual(readDrafts('other:bank', 'run1', questions, {}), {});
  assert.deepEqual(readDrafts('user:bank', 'run2', questions, {}), {});
  assert.deepEqual(readDrafts('user:bank', 'run1', questions, {}), {
    m: { type: 'multiple', values: ['A'] }, f: { type: 'fill', values: ['', '第二空'] }
  });
  assert.deepEqual(readDrafts('user:bank', 'run1', questions, { m: graded, f: graded }), {});
  assert.deepEqual(readDrafts('user:bank', 'run1', [{ id: 'm', type: 'multiple', options: [{ key: 'B' }] }], {}), {});
  const short = [{ id: 's', type: 'short' }];
  const draft = { s: { type: 'short' as const, values: ['AC\n 第二行'] } };
  assert.ok(writeDrafts('user:bank', 'run1', draft));
  assert.deepEqual(readDrafts('user:bank', 'run1', short, {}), draft);
  assert.deepEqual(readDrafts('user:bank', 'run1', short, {}, { s: '' }), {});
  assert.equal(writeDrafts('user:bank', 'run1', {}), true);
  assert.equal(data.size, 0);
});

test('celebrate only a completed chapter with graded answers, all correct', () => {
  const records = Object.fromEntries(questions.map(q => [q.id, graded]));
  const complete = practiceRunStats(questions, records);
  assert.ok(isPerfectChapter(complete, true));
  assert.ok(!isPerfectChapter(complete, false));
  assert.ok(!isPerfectChapter(practiceRunStats(questions, { r1: graded }), true));
  assert.ok(!isPerfectChapter(practiceRunStats(questions, { ...records, f: { ...graded, correct: false } }), true));
  const short = { id: 's', type: 'short' };
  assert.ok(!isPerfectChapter(practiceRunStats([short], {}, { s: '' }), true));
  assert.ok(!isPerfectChapter(practiceRunStats([...questions, short], records), true));
  assert.ok(isPerfectChapter(practiceRunStats([...questions, short], records, { s: '' }), true));
});
