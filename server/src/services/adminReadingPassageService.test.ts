import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { prisma } from '../db/prisma.js';
import { saveAdminReadingPassage } from './adminReadingPassageService.js';

const updatedAt = new Date('2026-02-02T02:02:02Z');
const item = {
  readingQuestion: 'What colour is the sky?',
  options: [{ label: 'A', content: 'Blue' }, { label: 'B', content: 'Green' }],
  answer: 'A'
};
const input = {
  bankId: 'bank', passageId: 'article', stem: 'Read the story.', readingPassage: 'The sky was blue.',
  expected: ['q1', 'q2'].map(id => ({ id, updatedAt: updatedAt.toISOString() })),
  questions: [{ ...item, id: 'q2' }, { ...item, readingQuestion: 'Another question' }]
};

function setup(t: TestContext) {
  const existing = [
    { id: 'q1', rawJson: { passageId: 'article' }, updatedAt },
    { id: 'q2', rawJson: { passageId: 'article' }, updatedAt },
    { id: 'q3', rawJson: { passageId: 'other' }, updatedAt }
  ];
  const writes: any[] = [];
  const deletions: string[] = [];
  const tx = {
    question: {
      findMany: async () => existing,
      aggregate: async ({ where }: any) => {
        assert.deepEqual(where, { bankId: 'bank' });
        return { _max: { sortOrder: 52 } };
      },
      update: async ({ where, data }: any) => { writes.push(data); return where; },
      create: async ({ data }: any) => { writes.push(data); return { id: 'q4' }; },
      deleteMany: async ({ where }: any) => { deletions.push(...where.id.in); }
    },
    questionOption: { deleteMany: async () => ({}), createMany: async () => ({}) }
  };
  const bank = prisma.bank;
  const findUnique = bank.findUnique;
  const transaction = prisma.$transaction;
  bank.findUnique = (async () => ({ id: 'bank' })) as any;
  prisma.$transaction = (async (callback: any) => callback(tx)) as any;
  t.after(() => {
    bank.findUnique = findUnique;
    prisma.$transaction = transaction;
  });
  return { writes, deletions };
}

test('editing a passage preserves import IDs, visibility and position, and appends new items after all bank questions', async t => {
  const { writes, deletions } = setup(t);
  await saveAdminReadingPassage(input);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].isActive, undefined);
  assert.equal(writes[0].sortOrder, undefined);
  assert.ok(writes.every(data => data.legacyId === undefined));
  assert.equal(writes[1].sortOrder, 53);
  assert.deepEqual(deletions, ['q1']);
});

test('stale edits cannot remove a newly added sibling or overwrite a changed passage', async t => {
  const { writes } = setup(t);
  await assert.rejects(saveAdminReadingPassage({ ...input, expected: input.expected.slice(1) }), /已被修改/);
  await assert.rejects(saveAdminReadingPassage({
    ...input, expected: input.expected.map(row => ({ ...row, updatedAt: new Date(0).toISOString() }))
  }), /已被修改/);
  assert.equal(writes.length, 0);
});

test('unknown or duplicate subquestion IDs cannot silently create or overwrite siblings', async t => {
  setup(t);
  await assert.rejects(saveAdminReadingPassage({ ...input, questions: [{ ...item, id: 'q3' }] }), /已变更或重复/);
  await assert.rejects(saveAdminReadingPassage({ ...input, questions: [input.questions[0], input.questions[0]] }), /已变更或重复/);
});
