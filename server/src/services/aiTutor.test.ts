import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { tutorHandler, tutorMessages, tutorTokens } from './aiTutor.js';
import { formatQuestion } from './questionService.js';

test('unauthorized users cannot request a lesson or opt in from the request body', async () => {
  const result = { status: (status: number) => ({ json: () => status }) } as unknown as Response;
  const req = { auth: { role: 'STUDENT', aiTutorEnabled: false }, body: { aiTutorEnabled: true } } as unknown as Request;
  assert.equal(await tutorHandler(req, result), 403);
});
test('hints omit answer keys, explanations and old replies including the solution', () => {
  const q = formatQuestion({ id: 'q', stem: '题干内容', type: 'short', answerJson: ['正确结果'], explanation: '正确原理' });
  const messages = tutorMessages(q, { questionId: 'q', mode: 'hint', selected: '选中项', text: '', history: [{ ask: '追问', reply: '之前给出的答案' }] });
  assert.match(JSON.stringify(messages), /题干内容/);
  assert.doesNotMatch(JSON.stringify(messages), /正确结果|正确原理|之前给出的答案|选中项/);
});
test('token reader handles fragmented UTF8 and skips hidden reasoning and metadata', async () => {
  const bytes = new TextEncoder().encode(': keepalive\r\ndata: {"choices":[{"delta":{"reasoning_content":"hidden","content":"第一步"}}]}\r\n\ndata: [DONE]\n');
  const stream = new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close(); } });
  let text = '';
  for await (const chunk of tutorTokens(stream)) text += chunk;
  assert.equal(text, '第一步');
  await assert.rejects(tutorTokens(new Response('data: {}\n').body!).next(), /incomplete/);
});

test('history is authorized, scoped to the authenticated student and question, and paginated backwards', async t => {
  const { tutorHistory } = await import('./aiTutor.js');
  const { prisma } = await import('../db/prisma.js');
  const original = prisma.tutorTurn.findMany;
  t.after(() => { prisma.tutorTurn.findMany = original; });
  let queries = 0;
  prisma.tutorTurn.findMany = (({ where, take }) => {
    queries++;
    assert.equal(where.userId, 'student-1');
    assert.equal(where.questionId, 'q1');
    assert.deepEqual(where.question.type.notIn, ['python', 'markdown']);
    assert.deepEqual(where.id, { lt: 32 });
    return Array.from({ length: take }, (_, index) => ({ id: 31-index }));
  }) as typeof original;
  const res = { set() {}, json: (data: unknown) => ({ data }), status: (status: number) => ({ json: (data: unknown) => ({ status, data }) }) } as unknown as Response;
  const req = { auth: { userId: 'student-1', role: 'STUDENT', aiTutorEnabled: false }, query: { questionId: 'q1', before: '32' } } as unknown as Request;
  assert.equal((await tutorHistory(req,res) as any).status, 403);
  assert.equal(queries, 0);
  req.auth!.aiTutorEnabled = true;
  const result = (await tutorHistory(req,res) as any).data.data;
  assert.equal(result.more, true);
  assert.equal(result.turns.length, 15);
  assert.equal(result.turns[0].id, 17);
  assert.equal(result.turns.at(-1).id, 31);
  await assert.rejects(tutorHistory({ ...req, query: { ...req.query, userId: 'other' } } as Request, res));
  assert.equal(queries, 1);
});

test('multiple choice distinguishes missing and incorrect answers; judge labels have an explicit meaning', () => {
  const input = { mode: 'mistake' as const, questionId: 'q', selected: 'A、C', text: '', history: [] };
  const multi = formatQuestion({ type: 'multiple', answerJson: ['A','B'], stem: '多选' });
  const material = JSON.parse(tutorMessages(multi, input)[1].content.slice('本题材料：'.length));
  assert.deepEqual(material.作答对照, { 选对: ['A'], 错选: ['C'], 漏选: ['B'] });
  const judge = formatQuestion({ type: 'judge', answerJson: ['错误'], stem: '判断' });
  assert.match(tutorMessages(judge, { ...input, selected: 'A' })[0].content, /A 表示正确，B 表示错误/);
});
