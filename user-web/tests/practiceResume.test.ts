import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applySavedPracticeQuestionOrder,
  newerPracticeResume,
  buildPracticeResumeKey,
  clearPracticeResume,
  clearPracticeResumesForUser,
  isPracticeResumeSnapshotComplete,
  practiceResumeShortAnswersFromSnapshot,
  practiceResumeUpdatedAt,
  readPracticeResumeSessionRecords,
  readPracticeResume,
  resolvePracticeResumeFirstUnansweredIndex,
  resolvePracticeResumeIndex,
  resolvePracticeResumeRestoreIndex,
  savePracticeResume,
  shouldAskToRestorePracticeResume,
  shouldClearPracticeResumeOnExit,
  shouldSavePracticeResumeSnapshot
} from '../src/utils/practiceResume';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    }
  };
}

test('practice resume saves and restores the current question by id', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'bank', 'bank-1']);
  const questions = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }];

  savePracticeResume(key, questions, 1, undefined, storage);

  assert.equal(readPracticeResume(key, storage)?.questionId, 'q2');
  assert.equal(readPracticeResume(key, storage)?.reviewedShortAnswers, undefined);
  assert.equal(resolvePracticeResumeIndex(key, questions, storage), 1);
  assert.equal(resolvePracticeResumeIndex(key, [{ id: 'q2' }, { id: 'q3' }], storage), 0);
});

test('practice resume can reuse a saved random question order', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'subject', 'subject-1', 'random']);
  const randomOrder = [{ id: 'q3' }, { id: 'q1' }, { id: 'q2' }];

  savePracticeResume(key, randomOrder, 2, undefined, storage);

  const restored = applySavedPracticeQuestionOrder(key, [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }, { id: 'q4' }], storage);
  assert.deepEqual(restored?.map((question) => question.id), ['q3', 'q1', 'q2', 'q4']);
  assert.equal(resolvePracticeResumeIndex(key, restored || [], storage), 2);
});

test('practice resume chooses the newest local or remote snapshot', () => {
  const older = {
    version: 1 as const,
    currentIndex: 0,
    questionId: 'q1',
    questionIds: ['q1', 'q2'],
    updatedAt: '2026-06-25T01:00:00.000Z'
  };
  const newer = {
    version: 1 as const,
    currentIndex: 1,
    questionId: 'q2',
    questionIds: ['q1', 'q2'],
    updatedAt: '2026-06-25T02:00:00.000Z'
  };

  assert.equal(newerPracticeResume(older, newer), newer);
  assert.equal(newerPracticeResume(newer, older), newer);
  assert.equal(practiceResumeUpdatedAt(newer) > practiceResumeUpdatedAt(older), true);
});

test('practice resume clear removes saved progress', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['memorize', 'subject', 'subject-1']);

  savePracticeResume(key, [{ id: 'q1' }, { id: 'q2' }], 1, undefined, storage);
  clearPracticeResume(key, storage);

  assert.equal(readPracticeResume(key, storage), null);
  assert.equal(resolvePracticeResumeIndex(key, [{ id: 'q1' }, { id: 'q2' }], storage), null);
});

test('clearing one account removes its practice, memorization and draft keys including orphaned drafts', () => {
  const storage = memoryStorage();
  const user = '学员:甲+1@example.com';
  const practice = buildPracticeResumeKey(user, ['practice', 'bank', 'b']);
  const memorize = buildPracticeResumeKey(user, ['memorize', 'subject', 's']);
  const orphanDraft = buildPracticeResumeKey(user, ['practice', 'question', 'q']) + ':drafts';
  const other = buildPracticeResumeKey(user + '2', ['practice', 'bank', 'b']);
  const preserved = [other, other + ':drafts', buildPracticeResumeKey('学员', ['practice']), 'app:preferences'];
  savePracticeResume(practice, [{ id: 'q', type: 'short' }], 0, {}, {
    reviewedShortAnswers: { q: '自己的答案' }
  }, storage);
  for (const key of [practice + ':drafts', memorize, orphanDraft, ...preserved]) storage.setItem(key, 'saved');

  assert.equal(clearPracticeResumesForUser(user, storage), true);
  assert.equal(readPracticeResume(practice, storage), null);
  assert.equal(storage.length, preserved.length);
  for (const key of preserved) assert.equal(storage.getItem(key), 'saved');
});

test('clearing resumes requires a user and reports blocked storage while clearing other accessible keys', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('account', ['practice', 'bank', '1']);
  const anonymous = buildPracticeResumeKey('', ['practice']);
  for (const item of [key, key + ':drafts', anonymous]) storage.setItem(item, 'saved');
  assert.equal(clearPracticeResumesForUser('', storage), false);
  assert.equal(clearPracticeResumesForUser('account', null), false);
  assert.equal(storage.length, 3);
  const removeItem = storage.removeItem;
  storage.removeItem = item => {
    if (item === key) throw new Error('storage denied');
    removeItem(item);
  };
  assert.equal(clearPracticeResumesForUser('account', storage), false);
  assert.equal(storage.getItem(key + ':drafts'), null);
  assert.equal(storage.getItem(anonymous), 'saved');
});

test('practice resume is cleared only after all questions are answered', () => {
  assert.equal(shouldClearPracticeResumeOnExit(3, 0), true);
  assert.equal(shouldClearPracticeResumeOnExit(3, 1), false);
  assert.equal(shouldClearPracticeResumeOnExit(0, 0), false);
});

test('practice resume preserves answer card session records', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'bank', 'bank-1']);
  const questions = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }];

  savePracticeResume(key, questions, 2, {
    q1: {
      correct: true,
      userAnswer: ['A'],
      answer: ['A'],
      explanation: 'right',
      clientAnswerId: 'q1:a',
      syncStatus: 'synced'
    },
    q2: {
      correct: false,
      userAnswer: ['B'],
      answer: ['C'],
      explanation: 'wrong',
      clientAnswerId: 'q2:b',
      syncStatus: 'pending'
    },
    stale: {
      correct: true,
      userAnswer: ['D'],
      answer: ['D'],
      explanation: ''
    }
  }, storage);

  const records = readPracticeResumeSessionRecords(key, questions, storage);
  assert.deepEqual(Object.keys(records).sort(), ['q1', 'q2']);
  assert.equal(records.q1.correct, true);
  assert.equal(records.q2.correct, false);
  assert.deepEqual(records.q2.userAnswer, ['B']);
});

test('viewing the first short answer without a note saves progress and resumes at the next question', () => {
  const storage = memoryStorage();
  const questions = [{ id: 'q1', type: 'short' }, { id: 'q2', type: 'short' }];
  const reviewedShortAnswers = { q1: '' };
  assert.equal(shouldSavePracticeResumeSnapshot(0, {}, reviewedShortAnswers), true);
  savePracticeResume('short', questions, 0, {}, { reviewedShortAnswers }, storage);
  const snapshot = readPracticeResume('short', storage);
  assert.deepEqual(practiceResumeShortAnswersFromSnapshot(snapshot, questions), reviewedShortAnswers);
  assert.deepEqual(snapshot?.sessionRecords, {});
  assert.equal(shouldAskToRestorePracticeResume(snapshot, questions, 0), true);
  assert.equal(resolvePracticeResumeRestoreIndex(snapshot, questions), 1);
  assert.equal(isPracticeResumeSnapshotComplete(snapshot, questions), false);
  assert.equal(isPracticeResumeSnapshotComplete(snapshot, questions.slice(0, 1)), true);
});

test('mixed practice keeps reviewed notes separate from graded records and counts both toward completion', () => {
  const storage = memoryStorage();
  const questions = [{ id: 'q1', type: 'short' }, { id: 'q2', type: 'fill' }, { id: 'doc', type: 'python' }];
  const graded = { correct: false, userAnswer: ['B'], answer: ['A'], explanation: '', durationSeconds: 7 };
  const note = '  ABC\n  第二行  ';
  const saved = savePracticeResume('mixed', questions, 0, { q1: graded, q2: graded }, {
    practiceSessionId: 'session', reviewedShortAnswers: { q1: note, q2: 'old', doc: '', stale: '' }
  }, storage);
  const snapshot = readPracticeResume('mixed', storage);
  for (const value of [saved, snapshot]) {
    assert.deepEqual(value?.reviewedShortAnswers, { q1: note });
    assert.deepEqual(Object.keys(value?.sessionRecords || {}), ['q2']);
    assert.equal(value?.sessionRecords?.q2.durationSeconds, 7);
    assert.equal(isPracticeResumeSnapshotComplete(value, questions, q => q.type === 'python'), true);
  }
  const changed = [{ id: 'q1', type: 'single' }, { id: 'q2', type: 'short' }];
  assert.deepEqual(readPracticeResumeSessionRecords('mixed', changed, storage), {});
  assert.deepEqual(practiceResumeShortAnswersFromSnapshot(snapshot, changed), {});
  assert.equal(isPracticeResumeSnapshotComplete(snapshot, changed), false);
  assert.equal(shouldAskToRestorePracticeResume(snapshot, changed, 0), false);
});

test('local and remote review data ignore malformed notes and preserve exactly 5000 characters', () => {
  const storage = memoryStorage();
  const questions = ['q1', 'q2', 'q3', 'q4'].map(id => ({ id, type: 'short' }));
  const valid = '字'.repeat(5000);
  const snapshot = savePracticeResume('notes', questions, 0, {}, {
    reviewedShortAnswers: { q1: valid, q2: valid + '字' }
  }, storage);
  assert.deepEqual(snapshot?.reviewedShortAnswers, { q1: valid });
  const invalid = { ' q1 ': valid, q2: valid + '字', q3: null, q4: ['A'], stale: 'old' };
  storage.setItem('notes', JSON.stringify({ ...snapshot, reviewedShortAnswers: invalid }));
  assert.deepEqual(readPracticeResume('notes', storage)?.reviewedShortAnswers, { q1: valid });
  const remote = JSON.parse(storage.getItem('notes')!);
  assert.deepEqual(practiceResumeShortAnswersFromSnapshot(remote, questions), { q1: valid });
  assert.equal(resolvePracticeResumeFirstUnansweredIndex(remote, questions), 1);
  assert.equal(shouldSavePracticeResumeSnapshot(0, {}, { q2: valid + '字' }), false);
});

test('practice resume restores to first unanswered question instead of last viewed question', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'bank', 'bank-1']);
  const questions = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }, { id: 'q4' }];

  const snapshot = savePracticeResume(key, questions, 3, {
    q1: {
      correct: true,
      userAnswer: ['A'],
      answer: ['A'],
      explanation: ''
    },
    q3: {
      correct: false,
      userAnswer: ['B'],
      answer: ['C'],
      explanation: ''
    }
  }, storage);

  assert.equal(resolvePracticeResumeIndex(key, questions, storage), 3);
  assert.equal(resolvePracticeResumeFirstUnansweredIndex(snapshot, questions), 1);
  assert.equal(resolvePracticeResumeRestoreIndex(snapshot, questions), 1);
});

test('practice resume restores last viewed question when no answer state exists', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'bank', 'bank-1']);
  const questions = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }, { id: 'q4' }];

  const snapshot = savePracticeResume(key, questions, 2, undefined, storage);

  assert.equal(resolvePracticeResumeFirstUnansweredIndex(snapshot, questions), 0);
  assert.equal(resolvePracticeResumeRestoreIndex(snapshot, questions), 2);
});

test('pending records remain restorable after the last viewed question leaves a wrong-question run', () => {
  const storage = memoryStorage();
  const questions = ['a', 'b', 'c'].map(id => ({ id, type: 'single' }));
  const snapshot = savePracticeResume('wrong', questions, 2, {
    a: {
      correct: true, userAnswer: ['B'], answer: ['B'], explanation: '',
      syncStatus: 'pending', clientAnswerId: 'a:pending'
    }
  }, storage);
  const remaining = questions.slice(0, 2);
  assert.equal(resolvePracticeResumeRestoreIndex(snapshot, remaining), 1);
  assert.equal(readPracticeResumeSessionRecords('wrong', remaining, storage).a.clientAnswerId, 'a:pending');
  const answeredOnly = remaining.slice(0, 1);
  const index = resolvePracticeResumeRestoreIndex(snapshot, answeredOnly);
  assert.equal(index, 0);
  assert.equal(shouldAskToRestorePracticeResume(snapshot, answeredOnly, index), true);
  assert.equal(resolvePracticeResumeRestoreIndex(snapshot, remaining.slice(1)), null);
});

test('practice resume detects completed snapshots and supports auto-answered questions', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'bank', 'bank-1']);
  const questions = [{ id: 'q1' }, { id: 'py1', type: 'python' }, { id: 'q2' }];

  const snapshot = savePracticeResume(key, questions, 2, {
    q1: {
      correct: true,
      userAnswer: ['A'],
      answer: ['A'],
      explanation: ''
    },
    q2: {
      correct: true,
      userAnswer: ['C'],
      answer: ['C'],
      explanation: ''
    }
  }, storage);

  assert.equal(
    isPracticeResumeSnapshotComplete(snapshot, questions, (question) => question.type === 'python'),
    true
  );
  assert.equal(resolvePracticeResumeFirstUnansweredIndex(snapshot, questions, (question) => question.type === 'python'), null);
});

test('practice resume asks before restoring meaningful saved progress', () => {
  const storage = memoryStorage();
  const key = buildPracticeResumeKey('user-1', ['practice', 'bank', 'bank-1']);
  const questions = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }];

  assert.equal(shouldAskToRestorePracticeResume(null, questions, 1), false);
  const firstQuestionSnapshot = savePracticeResume(key, questions, 0, undefined, storage);
  assert.equal(shouldAskToRestorePracticeResume(firstQuestionSnapshot, questions, 0), false);

  const secondQuestionSnapshot = savePracticeResume(key, questions, 1, undefined, storage);
  assert.equal(shouldAskToRestorePracticeResume(secondQuestionSnapshot, questions, 1), true);

  const answeredFirstSnapshot = savePracticeResume(key, questions, 0, {
    q1: {
      correct: true,
      userAnswer: ['A'],
      answer: ['A'],
      explanation: ''
    }
  }, storage);
  assert.equal(shouldAskToRestorePracticeResume(answeredFirstSnapshot, questions, 0), true);
});

test('practice resume skips empty first-question snapshots', () => {
  assert.equal(shouldSavePracticeResumeSnapshot(0), false);
  assert.equal(shouldSavePracticeResumeSnapshot(1), true);
  assert.equal(shouldSavePracticeResumeSnapshot(0, {
    q1: {
      correct: true,
      userAnswer: ['A'],
      answer: ['A'],
      explanation: ''
    }
  }), true);
});
