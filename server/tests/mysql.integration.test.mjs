import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { before, after } from 'node:test';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// This suite writes only to a disposable local instance with an explicit address.
const target = new URL(process.env.DATABASE_URL || 'mysql://missing');
if (target.hostname !== '127.0.0.1' || target.port !== '13317' || target.pathname !== '/qanda_review_test') {
  throw new Error('Integration tests require mysql://...@127.0.0.1:13317/qanda_review_test');
}
const { prisma } = await import('../dist/db/prisma.js');
const { env } = await import('../dist/config/env.js');
const { enqueuePracticeAnswerSessionSubmission, drainPracticeAnswerQueueForUser,
  markSessionQueueItemProcessed, markSessionQueueItemFailed } = await import('../dist/services/practiceAnswerQueueService.js');
const { processActivityAggregationBatch } = await import('../dist/services/activityAggregationService.js');
const { getAdminActivityDetail } = await import('../dist/services/adminAnalyticsService.js');
const { clearPracticeRecords, submitPracticeAnswer } = await import('../dist/services/practiceRecordService.js');
const { getBanksProgress } = await import('../dist/services/progressService.js');
const { createApp } = await import('../dist/app.js');
const { HttpError } = await import('../dist/utils/http.js');
const prefix = `integration-${Date.now()}`;
let bank, subject, questions, server, base;
const users = [];

async function user(suffix, role = 'STUDENT') {
  const item = await prisma.user.create({ data: { username: `${prefix}-${suffix}`, nickname: '测试学生',
    passwordHash: await bcrypt.hash('Integration_Only_2026!', 4), role, email: `${prefix}-${suffix}@qq.com` } });
  users.push(item); return item;
}
function submission(session, indexes) {
  return { practiceSessionId: `${prefix}-${session}`, clientSubmissionId: `${prefix}-${session}-${Math.random()}`,
    answers: indexes.map((index) => ({ questionId: questions[index].id, clientAnswerId: `${prefix}-${session}-${index}`, selected: ['A'], durationSeconds: 2 })) };
}
function headers(item, client = 'user') {
  const csrf = 'integration-csrf';
  const token = jwt.sign({ userId: item.id, role: item.role, username: item.username, audience: client,
    sessionVersion: 0, csrfToken: csrf }, env.jwtSecret);
  return { 'Content-Type': 'application/json', 'X-Qanda-Client': client, 'X-CSRF-Token': csrf,
    Cookie: `qanda_${client}_auth=${token}; qanda_${client}_csrf=${csrf}` };
}

before(async () => {
  subject = await prisma.subject.create({ data: { name: `${prefix}-subject` } });
  bank = await prisma.bank.create({ data: { name: `${prefix}-bank`, subjectId: subject.id } });
  questions = [];
  for (let i = 0; i < 8; i++) questions.push(await prisma.question.create({ data: {
    bankId: bank.id, type: 'single', stem: `测试题目 ${i}`, answerJson: ['A'], explanation: '测试解析',
    options: { create: [{ label: 'A', content: '正确选项', isCorrect: true }, { label: 'B', content: '错误选项' }] }
  } }));
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  const testUserIds = users.map(item => item.id);
  await prisma.adminOperationLog.deleteMany({ where: { adminId: { in: testUserIds } } });
  await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });
  if (subject) await prisma.subject.delete({ where: { id: subject.id } });
  await prisma.$disconnect();
});

test('MySQL parallel first submissions retain all accepted answers', async () => {
  const student = await user('concurrent');
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => enqueuePracticeAnswerSessionSubmission(student.id, submission('concurrent', [i]))));
  assert.equal(results.every((item) => item.accepted === 1), true);
  const row = await prisma.practiceAnswerSubmissionQueue.findFirst({ where: { userId: student.id } });
  assert.equal(row.answersJson.length, 8);
  await drainPracticeAnswerQueueForUser(student.id);
  assert.equal(await prisma.userAnswer.count({ where: { userId: student.id } }), 8);
  const done = await prisma.practiceAnswerSubmissionQueue.findUnique({ where: { id: row.id } });
  assert.equal(done.status, 'processed'); assert.equal(done.payloadVersion, done.processedPayloadVersion);
});

test('MySQL appended payload survives completion of an older version', async () => {
  const student = await user('append');
  await enqueuePracticeAnswerSessionSubmission(student.id, submission('append', [0]));
  const row = await prisma.practiceAnswerSubmissionQueue.findFirst({ where: { userId: student.id } });
  const item = await prisma.practiceAnswerSubmissionQueue.update({ where: { id: row.id }, data: { status: 'processing', lockedAt: new Date() } });
  await enqueuePracticeAnswerSessionSubmission(student.id, submission('append', [1]));
  assert.equal(await markSessionQueueItemProcessed(item, { answerCount: 1, correctCount: 1, durationSeconds: 2 }), false);
  const retry = await prisma.practiceAnswerSubmissionQueue.findUnique({ where: { id: row.id } });
  assert.equal(retry.status, 'retrying'); assert.equal(retry.answersJson.length, 2);
  await drainPracticeAnswerQueueForUser(student.id);
  assert.equal(await prisma.userAnswer.count({ where: { userId: student.id } }), 2);
});

test('MySQL expired processing lease cannot override a new processor', async () => {
  const student = await user('lease');
  await enqueuePracticeAnswerSessionSubmission(student.id, submission('lease', [0]));
  const row = await prisma.practiceAnswerSubmissionQueue.findFirst({ where: { userId: student.id } });
  const old = await prisma.practiceAnswerSubmissionQueue.update({ where: { id: row.id }, data: { status: 'processing', lockedAt: new Date(Date.now() - 180000) } });
  const fresh = new Date();
  await prisma.practiceAnswerSubmissionQueue.update({ where: { id: row.id }, data: { lockedAt: fresh } });
  await markSessionQueueItemFailed(old, new HttpError('old failure', 400));
  assert.equal(await markSessionQueueItemProcessed(old, { answerCount: 1, correctCount: 1, durationSeconds: 2 }), false);
  const current = await prisma.practiceAnswerSubmissionQueue.findUnique({ where: { id: row.id } });
  assert.equal(current.status, 'processing'); assert.equal(current.lockedAt.getTime(), fresh.getTime());
});

test('MySQL late commits and concurrent aggregators count every answer exactly once', async () => {
  const student = await user('late');
  let visible, finish;
  const ready = new Promise((resolve) => { visible = resolve; });
  const commit = new Promise((resolve) => { finish = resolve; });
  const early = prisma.$transaction(async (tx) => {
    await tx.userAnswer.create({ data: { userId: student.id, questionId: questions[0].id, selectedJson: ['A'], isCorrect: true,
      createdAt: new Date('2026-10-07T00:00:00Z'), durationSeconds: 2 } });
    visible(); await commit;
  }, { timeout: 15000 });
  await ready;
  await prisma.userAnswer.create({ data: { userId: student.id, questionId: questions[1].id, selectedJson: ['A'], isCorrect: true,
    createdAt: new Date('2026-10-07T00:00:01Z'), durationSeconds: 2 } });
  try { await processActivityAggregationBatch(); } finally { finish(); await early; }
  await Promise.all([processActivityAggregationBatch(), processActivityAggregationBatch()]);
  await processActivityAggregationBatch();
  const stat = await prisma.userDailyActivityStat.findFirst({ where: { userId: student.id } });
  assert.equal(stat.answerCount, 2); assert.equal(stat.durationSeconds, 4);
  assert.equal(stat.firstAnsweredAt.toISOString(), '2026-10-07T00:00:00.000Z');
});

test('MySQL clearing records removes derived totals and rejects a stale queued write', async () => {
  const student = await user('clear');
  await enqueuePracticeAnswerSessionSubmission(student.id, submission('clear', [0]));
  const row = await prisma.practiceAnswerSubmissionQueue.findFirst({ where: { userId: student.id } });
  const old = await prisma.practiceAnswerSubmissionQueue.update({ where: { id: row.id }, data: { status: 'processing', lockedAt: new Date() } });
  await submitPracticeAnswer(student.id, questions[1].id, ['A'], 1, `${prefix}-clear-direct`);
  await processActivityAggregationBatch();
  await clearPracticeRecords(student.id);
  await assert.rejects(submitPracticeAnswer(student.id, questions[0].id, ['A'], 2, `${prefix}-clear-stale`, { kind: 'session', id: row.id, lockedAt: old.lockedAt }), /已更新或清除/);
  await processActivityAggregationBatch();
  assert.equal(await prisma.userAnswer.count({ where: { userId: student.id } }), 0);
  assert.equal(await prisma.userDailyActivityStat.count({ where: { userId: student.id } }), 0);
});

test('MySQL bank progress returns only the latest answer per question', async () => {
  const student = await user('progress');
  await submitPracticeAnswer(student.id, questions[0].id, ['B'], 1, `${prefix}-progress-old`);
  await submitPracticeAnswer(student.id, questions[0].id, ['A'], 1, `${prefix}-progress-new`);
  const progress = (await getBanksProgress(student.id, [bank.id])).get(bank.id);
  assert.equal(progress.answerCount, 1); assert.equal(progress.correctCount, 1);
});

test('HTTP remote resume accepts the frontend metadata and restores it', async () => {
  const student = await user('resume');
  const snapshot = { version: 1, practiceSessionId: 'resume-session', scope: 'practice', submitted: false,
    currentIndex: 0, questionId: questions[0].id, questionIds: [questions[0].id], sessionRecords: {}, updatedAt: new Date().toISOString() };
  const saved = await fetch(`${base}/practice/sessions`, { method: 'PUT', headers: headers(student), body: JSON.stringify({ key: 'resume-key', snapshot }) });
  assert.equal(saved.status, 200); assert.equal((await saved.json()).data.snapshot.practiceSessionId, 'resume-session');
  const restored = await fetch(`${base}/practice/sessions?key=resume-key`, { headers: headers(student) });
  assert.deepEqual((await restored.json()).data.snapshot, snapshot);
});

test('HTTP batch contract accepts 500 records and rejects 501 safely', async () => {
  const student = await user('batch');
  const input = submission('batch', [0]);
  const first = input.answers[0];
  const answers = Array.from({ length: 500 }, (_, i) => ({ ...first, clientAnswerId: `${prefix}-batch-${i}`, isCorrect: true }));
  const accepted = await fetch(`${base}/practice/answers/batch`, { method: 'POST', headers: headers(student), body: JSON.stringify({ ...input, answers }) });
  assert.equal(accepted.status, 200);
  const oversized = await fetch(`${base}/practice/answers/batch`, { method: 'POST', headers: headers(student), body: JSON.stringify({ ...input, answers: [...answers, { ...first, clientAnswerId: 'extra', isCorrect: true }] }) });
  assert.equal(oversized.status, 400);
});

test('HTTP admin ranges and user summary remain consistent', async () => {
  const admin = await user('admin', 'ADMIN');
  const seven = await fetch(`${base}/admin/activity/detail?days=7`, { headers: headers(admin, 'admin') });
  const thirty = await fetch(`${base}/admin/activity/detail?days=30`, { headers: headers(admin, 'admin') });
  assert.equal((await seven.json()).data.days, 7); assert.equal((await thirty.json()).data.days, 30);
  const response = await fetch(`${base}/admin/users?pageSize=100`, { headers: headers(admin, 'admin') });
  const data = (await response.json()).data;
  assert.equal(data.summary.total, data.meta.total);
  assert.equal(data.summary.total, data.summary.activeCount + data.summary.inactiveCount);
});

test('HTTP audit search uses the same localized titles as the list for historical admin writes', async () => {
  const admin = await user('audit-title', 'ADMIN');
  const writes = [
    ['PUT', '/api/admin/system/controls', '修改系统控制'],
    ['POST', '/api/admin/announcements', '新增公告'],
    ['PUT', '/api/admin/announcements/123', '修改公告'],
    ['DELETE', '/api/admin/announcements/123', '删除公告'],
    ['POST', '/api/admin/reading-passages', '保存阅读理解']
  ];
  await prisma.adminOperationLog.createMany({
    data: writes.map(([method, path]) => ({
      adminId: admin.id, action: 'ADMIN_WRITE', method, path,
      summary: method + ' ' + path, statusCode: 200, durationMs: 4
    }))
  });
  for (const [method, path, keyword] of writes) {
    const query = new URLSearchParams({ keyword, action: 'ADMIN_WRITE' });
    const { rows } = await workspaceRequest(admin, 'audit-logs?' + query);
    const found = rows.filter(row => row.admin.id === admin.id);
    assert.equal(found.length, 1, keyword);
    assert.equal(found[0].title, keyword);
    assert.equal(found[0].summary, method + ' ' + path);
  }
});

test('HTTP inactive student search intersects email or nickname matches for rows, counts and batch targets', async () => {
  const keyword = 'q' + Date.now();
  const admin = await user(keyword + '-operator', 'ADMIN');
  const never = await user(keyword + '-never');
  const recent = await user(keyword + '-recent');
  const dormant = await user('dormant-by-name');
  const unrelated = await user('other-student');
  await prisma.user.update({ where: { id: recent.id }, data: { lastActiveAt: new Date() } });
  await prisma.user.update({ where: { id: dormant.id }, data: {
    nickname: keyword, lastActiveAt: new Date(Date.now() - 45 * 86400000), isActive: false
  } });

  const query = new URLSearchParams({ keyword, recentActive: 'inactive30' });
  const list = await workspaceRequest(admin, 'users?' + query);
  assert.deepEqual(list.rows.map(row => row.id).sort(), [never.id, dormant.id].sort());
  assert.equal(list.meta.total, 2);
  assert.deepEqual(list.summary, {
    total: 2, activeCount: 1, inactiveCount: 1, nicknameViolationCount: 0,
    activeToday: 0, activeSevenDays: 0, inactiveThirtyDays: 2
  });

  query.set('status', 'active');
  query.set('nicknameStatus', 'normal');
  const filtered = await workspaceRequest(admin, 'users?' + query);
  const ids = filtered.rows.map(row => row.id);
  assert.deepEqual(ids, [never.id]);
  assert.equal(filtered.summary.total, 1);
  const response = await fetch(base + '/admin/users/batch', {
    method: 'PATCH', headers: headers(admin, 'admin'), body: JSON.stringify({ action: 'disable', ids })
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.count, 1);
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: never.id } })).isActive, false);
  assert.equal(await prisma.user.count({
    where: { id: { in: [recent.id, unrelated.id, admin.id] }, isActive: true }
  }), 3);
});

test('student catalog and stats follow admin publishing, colour and active bank counts', async () => {
  const admin = await user('catalog-admin', 'ADMIN');
  const student = await user('catalog-student');
  async function request(path, method = 'GET', data) {
    const response = await fetch(base + path, {
      method, headers: method === 'GET' ? headers(student) : headers(admin, 'admin'), body: JSON.stringify(data)
    });
    assert.equal(response.status, 200, path);
    return (await response.json()).data;
  }

  const created = await request('/admin/subjects', 'POST', { name: prefix, isActive: false });
  const path = '/admin/subjects/' + created.id;
  async function check(expected) {
    const catalog = await request('/subjects');
    const stats = await request('/practice/stats');
    for (const items of [catalog, stats.subjectStats]) {
      const item = items.find(row => row.id === created.id);
      if (expected) {
        assert.ok(item);
        assert.equal(item.name, expected.name);
        assert.equal(item.color, expected.color);
        assert.equal(item.bankCount, expected.bankCount);
      } else {
        assert.equal(item, undefined);
      }
    }
  }

  try {
    await check(null);
    const name = prefix + '-renamed';
    const color = 'rgba(33, 150, 91, 0.8)';
    await request(path, 'PUT', { name, color, isActive: true });
    await check({ name, color, bankCount: 0 });
    const unit = await request('/admin/banks', 'POST', { name: '新单元', subjectId: created.id });
    await check({ name, color, bankCount: 1 });
    const question = await request('/admin/questions', 'POST', {
      bankId: unit.id, type: 'single', stem: '测试题目', answer: ['A'],
      options: [{ label: 'A', content: '选项一' }, { label: 'B', content: '选项二' }]
    });
    await prisma.wrongQuestion.create({ data: { userId: student.id, questionId: question.id } });
    assert.equal((await request('/practice/review-summary')).wrongQuestionCount, 1);
    await request('/admin/banks/' + unit.id, 'PUT', { isActive: false });
    assert.equal((await request('/practice/review-summary')).wrongQuestionCount, 0);
    await request(path, 'PUT', { color: null });
    await check({ name, color: null, bankCount: 0 });
  } finally {
    await prisma.subject.delete({ where: { id: created.id } });
  }
});

async function workspaceRequest(admin, path, body, expectedStatus = 200) {
  const response = await fetch(base + '/admin/' + path, {
    method: body ? 'POST' : 'GET', headers: headers(admin, 'admin'), body: Buffer.isBuffer(body) ? body : JSON.stringify(body)
  });
  const result = await response.json();
  assert.equal(response.status, expectedStatus, path + ' ' + result.message);
  return result.data;
}

test('the shared example imports all six types and only grades objective answers', async (t) => {
  const admin = await user('import-example', 'ADMIN');
  const student = await user('example-student');
  const url = new URL('../src/skills/qanda-import/references/example.json', import.meta.url);
  const payload = JSON.parse(await readFile(url, 'utf8'));
  const unit = await prisma.bank.create({ data: { subjectId: subject.id, name: prefix + '-example' } });
  t.after(() => prisma.bank.deleteMany({ where: { id: unit.id } }));
  const input = { subjectId: subject.id, bankId: unit.id, payload };
  const expected = await workspaceRequest(admin, 'import/preview', input);
  const result = await workspaceRequest(admin, 'import/json', { ...input, expected });
  assert.equal(result.createdCount, payload.questions.length);
  assert.equal((await workspaceRequest(admin, 'import/preview', input)).updatedCount, payload.questions.length);
  const response = await fetch(base + '/banks/' + unit.id + '/questions', { headers: headers(student) });
  assert.equal(response.status, 200);
  const rows = (await response.json()).data.questions;
  assert.deepEqual(new Set(rows.map(row => row.type)), new Set(['single', 'multiple', 'judge', 'fill', 'short', 'reading']));
  for (const [index, item] of payload.questions.entries()) {
    const row = rows[index];
    assert.equal(row.question, item.question);
    if (item.type === 'short') {
      assert.deepEqual(row.answer, [item.answer]);
      assert.deepEqual(row.options, []);
      assert.equal(row.explanation, item.explanation);
      continue;
    }
    if (item.type === 'judge') {
      assert.deepEqual(row.options.map(option => [option.key, option.text]), [['A', '正确'], ['B', '错误']]);
    } else if (item.type === 'fill') {
      assert.deepEqual(row.fillBlanks.map(blank => blank.answer), item.blanks.map(blank => blank.answer));
    } else {
      assert.deepEqual(row.options.map(({ key, text }) => ({ key, text })), item.options);
    }
    const selected = item.type === 'fill' ? item.blanks.map(blank => blank.answer.at(-1)) : item.answer;
    assert.equal((await submitPracticeAnswer(student.id, row.id, selected)).correct, true, item.type);
  }
});

test('short answers support edits, resume and favorites without affecting graded progress', async (t) => {
  const admin = await user('short-admin', 'ADMIN');
  const student = await user('short-student');
  const unit = await prisma.bank.create({ data: { subjectId: subject.id, name: prefix + '-short' } });
  t.after(() => prisma.bank.deleteMany({ where: { id: unit.id } }));
  const input = { bankId: unit.id, type: 'short', stem: '请说明原因。', answer: ['AC'] };
  for (const answer of [[], [' '], ['A', 'C'], [['A']], ['字'.repeat(5001)]]) {
    await workspaceRequest(admin, 'questions', { ...input, answer }, 400);
  }
  await workspaceRequest(admin, 'questions', { ...input, options: [{ label: 'A', content: '选项' }] }, 400);
  const created = await workspaceRequest(admin, 'questions', input);
  assert.deepEqual(created.answerJson, ['AC']);
  const reference = 'AC\n  Keep This Case.\n第二点。';
  const update = await fetch(base + '/admin/questions/' + created.id, {
    method: 'PUT', headers: headers(admin, 'admin'), body: JSON.stringify({ answer: [' ' + reference + ' '] })
  });
  assert.equal(update.status, 200);
  const filtered = await workspaceRequest(admin, 'questions?bankId=' + unit.id + '&type=short');
  assert.deepEqual(filtered.counts, { short: 1 });
  assert.deepEqual(filtered.rows[0].answerJson, [reference]);

  async function request(path, data, status = 200, method = data ? 'POST' : 'GET') {
    const response = await fetch(base + path, { method, headers: headers(student), body: JSON.stringify(data) });
    const result = await response.json();
    assert.equal(response.status, status, path + ' ' + result.message);
    return result.data;
  }
  const [row] = (await request('/banks/' + unit.id + '/questions')).questions;
  assert.deepEqual(row.answer, [reference]);
  assert.deepEqual(row.options, []);
  const snapshot = { version: 1, questionId: row.id, questionIds: [row.id], currentIndex: 0,
    sessionRecords: {}, reviewedShortAnswers: { [row.id]: '' } };
  await request('/practice/sessions', { key: 'short', snapshot }, 200, 'PUT');
  assert.deepEqual((await request('/practice/sessions?key=short')).snapshot.reviewedShortAnswers, snapshot.reviewedShortAnswers);
  assert.equal((await request('/practice/review-summary')).favoriteCount, 0);
  await request('/practice/favorites/' + row.id + '/toggle', { favorite: true });
  assert.equal((await request('/practice/review-summary')).favoriteCount, 1);
  assert.deepEqual((await request('/practice/favorites'))[0].answer, [reference]);
  const attempt = { questionId: row.id, selected: ['完全不同的表述'] };
  await request('/practice/answers', attempt, 400);
  const answers = [{ ...attempt, clientAnswerId: prefix + '-short-attempt', isCorrect: false }];
  const rejected = await request('/practice/answers/batch', {
    answers: [...answers, { ...answers[0], questionId: questions[0].id, clientAnswerId: prefix + '-valid', selected: ['A'] }],
    practiceSessionId: prefix + '-short'
  }, 400);
  assert.deepEqual(rejected.questionIds, [row.id]);
  assert.deepEqual(await request('/practice/wrongs'), []);
  const stats = await request('/practice/stats?subjectId=' + subject.id);
  assert.equal(stats.answerCount, 0);
  assert.equal(stats.favoriteCount, 1);
  assert.equal(stats.gradedQuestionCount, stats.totalQuestionCount - 1);
  const item = (await request('/subjects/' + subject.id + '/banks')).find(bank => bank.id === unit.id);
  assert.equal(item.questionCount, 1);
  assert.equal(item.gradedQuestionCount, 0);
  assert.equal(item.answeredCount, 0);

  // The old verdict must not be shown next to a new reference-only prompt.
  const oldQuestion = await workspaceRequest(admin, 'questions', {
    bankId: unit.id, type: 'judge', stem: '判断', answer: ['A']
  });
  await submitPracticeAnswer(student.id, oldQuestion.id, ['B']);
  assert.equal((await workspaceRequest(admin, 'users/' + student.id)).stats.wrongCount, 1);
  const conversion = await fetch(base + '/admin/questions/' + oldQuestion.id, {
    method: 'PUT', headers: headers(admin, 'admin'), body: JSON.stringify(input)
  });
  assert.equal(conversion.status, 200);
  const detail = await workspaceRequest(admin, 'users/' + student.id);
  const list = await workspaceRequest(admin, 'users?keyword=' + encodeURIComponent(student.email));
  for (const counts of [detail.stats, list.rows[0]]) {
    assert.equal(counts.answerCount, 0);
    assert.equal(counts.wrongCount, 0);
    assert.equal(counts.favoriteCount, 1);
  }
  assert.deepEqual(detail.recentAnswers, []);
  assert.deepEqual(await request('/practice/wrongs'), []);
  assert.equal((await request('/practice/stats?subjectId=' + subject.id)).answerCount, 0);
});

test('HTTP import preview is read-only and type counts include matching reading subquestions across pages', async (t) => {
  const admin = await user('import-admin', 'ADMIN');
  const name = prefix + '-import';
  t.after(() => prisma.subject.deleteMany({ where: { name } }));
  const passage = {
    type: 'reading', question: '阅读短文', passageId: 'trip', readingPassage: 'Mia travels by train.',
    options: [{ key: 'A', text: 'Train' }, { key: 'B', text: 'Bus' }], answer: ['A']
  };
  const payload = {
    subject: { name }, unit: { name: '旅行' },
    questions: [
      { type: 'judge', question: '交通方式是火车', answer: ['A'], id: 'judge-1' },
      { ...passage, readingQuestion: '交通方式是什么？' },
      { ...passage, readingQuestion: '哪种交通方式没有出现？', answer: ['B'] },
      { type: 'fill', question: '补全人名', blanks: [{ answer: ['Mia'] }] }
    ]
  };
  const preview = await workspaceRequest(admin, 'import/preview', { payload });
  assert.equal(preview.subjectId, null);
  assert.equal(preview.bankId, null);
  assert.equal(preview.createdCount, 4);
  assert.equal(preview.updatedCount, 0);
  assert.equal(await prisma.subject.count({ where: { name } }), 0);
  const saved = await workspaceRequest(admin, 'import/json', { payload, expected: preview });
  assert.equal(saved.questionCount, 4);
  assert.equal(saved.subject.name, name);
  const bankId = saved.bank.id;
  const list = await workspaceRequest(admin, 'questions?bankId=' + bankId + '&pageSize=1');
  assert.deepEqual(list.counts, { judge: 1, fill: 1, reading: 2 });
  assert.equal(list.meta.total, 4);
  assert.equal(list.rows.length, 1);
  const query = new URLSearchParams({ bankId, keyword: '交通方式', type: 'reading', pageSize: '1', page: '2' });
  const filtered = await workspaceRequest(admin, 'questions?' + query);
  assert.deepEqual(filtered.counts, { judge: 1, reading: 2 });
  assert.equal(filtered.meta.total, 2);
  assert.equal(filtered.rows[0].rawJson.readingQuestion, payload.questions[2].readingQuestion);
  assert.deepEqual(filtered.rows[0].answerJson, ['B']);

  // The stored siblings are part of the passage even when the file only updates one subquestion.
  const target = { subjectId: saved.subject.id, bankId };
  const partial = { ...target, payload: { questions: [payload.questions[1]] } };
  const partialPreview = await workspaceRequest(admin, 'import/preview', partial);
  assert.equal(partialPreview.updatedCount, 1);
  for (const change of [{ readingPassage: 'Another story.' }, { question: '其他总题干' }, { score: 2 }]) {
    const invalid = { ...target, payload: { questions: [{ ...payload.questions[1], ...change }] } };
    await workspaceRequest(admin, 'import/preview', invalid, 400);
    await workspaceRequest(admin, 'import/json', { ...invalid, expected: partialPreview }, 400);
  }
  const additions = Array.from({ length: 99 }, (_, index) => ({ ...passage, readingQuestion: '附加题 ' + index }));
  await workspaceRequest(admin, 'import/preview', { ...target, payload: { questions: additions } }, 400);
  const changedGroup = payload.questions.slice(1, 3).map(item => ({ ...item, score: 2, readingPassage: 'A new train.' }));
  const groupPreview = await workspaceRequest(admin, 'import/preview', { ...target, payload: { questions: changedGroup } });
  assert.equal(groupPreview.updatedCount, 2);

  // Reusing a preview for a new bank must never silently turn inserts into updates.
  await workspaceRequest(admin, 'import/json', { payload, expected: preview }, 400);
  payload.questions[0].question = '更新后的判断题';
  payload.questions.push({ type: 'judge', question: '新增判断题', answer: ['B'] });
  const update = await workspaceRequest(admin, 'import/preview', { payload });
  assert.equal(update.bankId, bankId);
  assert.equal(update.createdCount, 1);
  assert.equal(update.updatedCount, 4);
  assert.equal(await prisma.question.count({ where: { bankId } }), 4);
  assert.equal(typeof update.version, 'string');
  const first = { id: list.rows[0].id };
  await prisma.question.update({ where: first, data: { explanation: '另一位管理员刚刚修改了解析' } });
  await workspaceRequest(admin, 'import/json', { payload, expected: update }, 400);
  assert.equal((await prisma.question.findUniqueOrThrow({ where: first })).explanation, '另一位管理员刚刚修改了解析');
  assert.equal(await prisma.question.count({ where: { bankId } }), 4);
  const refreshed = await workspaceRequest(admin, 'import/preview', { payload });
  assert.notEqual(refreshed.version, update.version);
  assert.deepEqual({ ...refreshed, version: update.version }, update);
  await workspaceRequest(admin, 'import/json', { payload, expected: refreshed });
  const rows = await prisma.question.findMany({ where: { bankId }, orderBy: { sortOrder: 'asc' } });
  assert.equal(rows.length, 5);
  assert.equal(rows[0].id, list.rows[0].id);
  assert.equal(rows[0].stem, '更新后的判断题');
  assert.equal(rows[4].stem, '新增判断题');
});

test('HTTP import rejects duplicate JSON fields and malformed UTF-8 before either endpoint can silently change the input', async (t) => {
  const admin = await user('import-bytes', 'ADMIN');
  const unit = await prisma.bank.create({ data: { subjectId: subject.id, name: prefix + '-bytes' } });
  t.after(() => prisma.bank.deleteMany({ where: { id: unit.id } }));
  const question = { type: 'judge', question: '编码验证\uFFFD', answer: ['A'] };
  const input = { subjectId: subject.id, bankId: unit.id, payload: { questions: [question] } };
  const expected = await workspaceRequest(admin, 'import/preview', input);
  for (const [path, body] of [['import/preview', input], ['import/json', { ...input, expected }]]) {
    const json = JSON.stringify(body);
    const [left, right] = json.split('\uFFFD');
    const malformed = [
      Buffer.from(json.replace('"answer":', '"answer":["B"],"answer":')),
      Buffer.from(json.replace('"answer":', '"\\u0061nswer":["B"],"answer":')),
      Buffer.concat([Buffer.from(left), Buffer.from([0xff]), Buffer.from(right)])
    ];
    for (const bytes of malformed) {
      // A permissive decoder would silently produce the exact payload from the valid preview.
      assert.deepEqual(JSON.parse(bytes.toString('utf8')), body);
      await workspaceRequest(admin, path, bytes, 400);
    }
  }
  assert.equal(await prisma.question.count({ where: { bankId: unit.id } }), 0);
});

test('HTTP import requires preview and rejects malformed files, invalid rows and missing destinations without writing', async (t) => {
  const admin = await user('import-errors', 'ADMIN');
  const unit = await prisma.bank.create({ data: { subjectId: subject.id, name: prefix + '-target' } });
  t.after(() => prisma.bank.deleteMany({ where: { id: unit.id } }));
  const first = { type: 'judge', question: '判断题', answer: ['A'] };
  const payload = { subject: { name: subject.name }, unit: { name: unit.name }, questions: [first] };
  const input = { subjectId: subject.id, bankId: unit.id, payload };
  const preview = await workspaceRequest(admin, 'import/preview', input);
  assert.equal(preview.bankId, unit.id);
  await workspaceRequest(admin, 'import/json', input, 400);
  await workspaceRequest(admin, 'import/json', payload, 400);
  for (const value of [first, [first], { data: payload }, { ...payload, version: 2 }]) {
    await workspaceRequest(admin, 'import/preview', { ...input, payload: value }, 400);
    await workspaceRequest(admin, 'import/json', { ...input, payload: value, expected: preview }, 400);
  }
  const options = [{ key: 'A', text: 'Train' }, { key: 'B', text: 'Bus' }];
  for (const second of [
    first,
    { ...first, question: '自定义判断选项', options },
    { type: 'single', question: '缺选项', answer: ['B'] },
    { type: 'multiple', question: '只有一项', answer: ['A'], options },
    { type: 'reading', question: '阅读', passageId: 'p1', readingPassage: 'Train.', readingQuestion: 'Which?', options, answer: 'A' },
    { type: 'fill', question: '单空', blanks: [{ answer: [null] }] }
  ]) {
    const invalid = { ...input, payload: { ...payload, questions: [first, second] } };
    await workspaceRequest(admin, 'import/preview', invalid, 400);
    await workspaceRequest(admin, 'import/json', { ...invalid, expected: preview }, 400);
  }
  assert.equal(await prisma.question.count({ where: { bankId: unit.id } }), 0);
  // Editing metadata preserves names, destination IDs and preview counts.
  await prisma.bank.update({ where: { id: unit.id }, data: { description: '题库已修改' } });
  await workspaceRequest(admin, 'import/json', { ...input, expected: preview }, 400);
  const latest = await workspaceRequest(admin, 'import/preview', input);
  await prisma.subject.update({ where: { id: subject.id }, data: { description: '科目已修改' } });
  await workspaceRequest(admin, 'import/json', { ...input, expected: latest }, 400);
  assert.equal(await prisma.question.count({ where: { bankId: unit.id } }), 0);
  const refreshed = await workspaceRequest(admin, 'import/preview', input);
  const saved = await workspaceRequest(admin, 'import/json', { ...input, expected: refreshed });
  assert.equal(saved.createdCount, 1);
  await prisma.bank.delete({ where: { id: unit.id } });
  await workspaceRequest(admin, 'import/preview', input, 400);
  await workspaceRequest(admin, 'import/json', { ...input, expected: preview }, 400);
  assert.equal(await prisma.bank.count({ where: { subjectId: subject.id, name: unit.name } }), 0);
});

test('Markdown documents keep original source, images, old custom labels and searchable body text', async (t) => {
  const admin = await user('md-admin', 'ADMIN');
  const student = await user('md-reader');
  const unit = await prisma.bank.create({ data: { subjectId: subject.id, name: prefix + '-documents' } });
  t.after(() => prisma.bank.deleteMany({ where: { id: unit.id } }));
  const bankId = unit.id;
  const body = '    print("保持缩进")\n\n## 光合作用\n\n![叶绿体](/uploads/markdown/example.png)\n\n';
  const doc = { bankId, type: 'markdown', stem: '生物笔记', answer: [body], typeLabel: '学习资料' };
  const created = await workspaceRequest(admin, 'questions', doc);
  assert.equal(created.type, 'python');
  assert.deepEqual(created.answerJson, [body]);
  assert.equal(created.typeLabel, '学习资料');
  assert.equal((await workspaceRequest(admin, 'dashboard')).questionTypeCounts.find(row => row.type === 'python').label, 'Markdown 文档');
  for (const type of ['python', 'markdown']) {
    const query = new URLSearchParams({ bankId, type, keyword: '光合作用' });
    const list = await workspaceRequest(admin, 'questions?' + query);
    assert.deepEqual(list.counts, { python: 1 });
    assert.equal(list.rows[0].id, created.id);
  }
  const editedBody = body + '- 叶绿素\n  - 叶绿素 a\n';
  const result = await fetch(base + '/admin/questions/' + created.id, {
    method: 'PUT', headers: headers(admin, 'admin'), body: JSON.stringify({ type: 'python', answer: [editedBody] })
  });
  assert.equal(result.status, 200);
  const edited = (await result.json()).data;
  assert.equal(edited.typeLabel, doc.typeLabel);
  assert.deepEqual(edited.answerJson, [editedBody]);

  const legacy = { type: 'python', question: '旧版程序设计', answer: body, typeLabel: '程序设计', id: 'old' };
  const sections = { type: 'python', content: '分段文档', answer: ['    print(3)', ' ', '第二段\n'] };
  const input = { subjectId: subject.id, bankId, payload: { questions: [legacy, { type: 'markdown', stem: '新版文档', answer: [body] }, sections] } };
  const preview = await workspaceRequest(admin, 'import/preview', input);
  assert.equal(preview.createdCount, 3);
  await workspaceRequest(admin, 'import/json', { ...input, expected: preview });
  const reimport = { ...input, payload: { questions: [{ id: legacy.id, question: legacy.question, type: 'markdown', answer: [editedBody] }] } };
  const expected = await workspaceRequest(admin, 'import/preview', reimport);
  assert.equal((await workspaceRequest(admin, 'import/json', { ...reimport, expected })).updatedCount, 1);
  const response = await fetch(base + '/banks/' + bankId + '/questions', { headers: headers(student) });
  assert.equal(response.status, 200);
  const rows = (await response.json()).data.questions;
  assert.deepEqual(rows.map(row => row.type), ['python', 'python', 'python', 'python']);
  assert.deepEqual(rows.map(row => row.answer), [[editedBody], [editedBody], [body], ['    print(3)\n\n第二段\n']]);
  assert.equal(rows[1].typeLabel, '程序设计');

  for (const answer of [['  '], ['图'.repeat(100001)], ['图'.repeat(99999), '文'], [['非文档']]]) {
    await workspaceRequest(admin, 'questions', { ...doc, answer }, 400);
    await workspaceRequest(admin, 'import/preview', { ...input, payload: { questions: [{ ...legacy, answer }] } }, 400);
  }

  const judge = { type: 'judge', question: legacy.question, answer: ['A'] };
  const otherType = { ...input, payload: { questions: [judge] } };
  const separate = await workspaceRequest(admin, 'import/preview', otherType);
  assert.equal(separate.createdCount, 1);
  assert.equal(separate.updatedCount, 0);
  const collision = { ...input, payload: { questions: [{ ...judge, id: legacy.id }] } };
  await workspaceRequest(admin, 'import/preview', collision, 400);
  await workspaceRequest(admin, 'import/json', { ...collision, expected: separate }, 400);
  assert.equal(await prisma.question.count({ where: { bankId, type: 'python' } }), 4);
});
