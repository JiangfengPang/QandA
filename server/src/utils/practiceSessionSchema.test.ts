import assert from 'node:assert/strict';
import test from 'node:test';
import { sessionSnapshotSchema } from './practiceSessionSchema.js';
import { savePracticeResume } from '../../../user-web/src/utils/practiceResume.js';

test('the actual frontend resume payload passes the server contract', () => {
  const snapshot = savePracticeResume('key', [{ id: 'q1' }], 0, {
    q1: { correct: true, userAnswer: ['A'], answer: ['A'], explanation: '解析', durationSeconds: 7, clientAnswerId: 'a1', syncStatus: 'pending' }
  }, { practiceSessionId: 'session', scope: 'bank:1', submitted: false }, {
    getItem: () => null, setItem: () => {}, removeItem: () => {}
  });
  assert.ok(snapshot);
  assert.deepEqual(sessionSnapshotSchema.parse(snapshot), snapshot);
});

test('legacy resumes remain valid and malformed or unknown fields are rejected', () => {
  const old = { version: 1, currentIndex: 0, questionId: 'q1', questionIds: ['q1'] };
  assert.equal(sessionSnapshotSchema.safeParse(old).success, true);
  assert.equal(sessionSnapshotSchema.safeParse({ ...old, currentIndex: 1 }).success, false);
  assert.equal(sessionSnapshotSchema.safeParse({ ...old, submitted: 'false' }).success, false);
  assert.equal(sessionSnapshotSchema.safeParse({ ...old, extra: true }).success, false);
});

test('a reviewed short answer may be empty or contain a multiline note without a grade', () => {
  const questions = [{ id: 's1', type: 'short' }, { id: 's2', type: 'short' }];
  const reviewedShortAnswers = { s1: '', s2: 'AC\n  DC' };
  const snapshot = savePracticeResume('key', questions, 1, {}, { reviewedShortAnswers }, {
    getItem: () => null, setItem: () => {}, removeItem: () => {}
  });
  const parsed = sessionSnapshotSchema.parse(snapshot);
  assert.deepEqual(parsed.reviewedShortAnswers, reviewedShortAnswers);
  assert.deepEqual(parsed.sessionRecords, {});
  for (const note of [true, ['answer'], 'x'.repeat(5001)]) {
    assert.equal(sessionSnapshotSchema.safeParse({ ...snapshot, reviewedShortAnswers: { s1: note } }).success, false);
  }
});

test('resumed answer durations follow the same range as answer submission', () => {
  const snapshot = (durationSeconds: number) => ({
    version: 1, currentIndex: 0, questionId: 'q', questionIds: ['q'],
    sessionRecords: { q: { correct: false, durationSeconds } }
  });
  assert.equal(sessionSnapshotSchema.safeParse(snapshot(1800)).success, true);
  for (const n of [-1, 1.5, 1801]) assert.equal(sessionSnapshotSchema.safeParse(snapshot(n)).success, false);
});
