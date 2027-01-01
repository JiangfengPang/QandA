import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../app.js';

test('the student listener cannot issue an admin session', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Qanda-Client': 'user' },
    body: JSON.stringify({ username: 'test', password: 'test-only', adminOnly: true })
  });
  assert.equal(response.status, 403);
  assert.equal(response.headers.has('set-cookie'), false);
});

test('account pace keeps the last delay when toggled and isolates accounts', async t => {
  const { prisma } = await import('../db/prisma.js');
  const { updatePreferences, publicUser } = await import('../services/authService.js');
  const base = { username: 'test', nickname: 'test', role: 'STUDENT' as const, isActive: true, createdAt: new Date() };
  const users = new Map(['a', 'b'].map(id => [id, { ...base, id }]));
  const original = prisma.user.update;
  t.after(() => { prisma.user.update = original; });
  prisma.user.update = (({ where, data }) =>
    Object.assign(users.get(where.id!)!, data)) as typeof original;
  const read = (id: string) => publicUser(users.get(id)!).preferences;
  assert.equal(read('a').answerHaptics, true);
  await updatePreferences('a', { answerHaptics: false });
  assert.equal(read('b').answerHaptics, true);
  assert.equal(read('a').autoAdvanceSeconds, 2);
  for (const seconds of [1, 2, 5, 1.5] as const) {
    await updatePreferences('a', { autoAdvanceOnCorrect: true, autoAdvanceSeconds: seconds });
    assert.equal(read('a').autoAdvanceSeconds, seconds);
  }
  await updatePreferences('a', { autoAdvanceOnCorrect: false });
  assert.equal(read('a').autoAdvanceOnCorrect, false);
  assert.equal(read('b').autoAdvanceOnCorrect, true);
  assert.equal(read('b').autoAdvanceSeconds, 2);
  await updatePreferences('a', { autoAdvanceOnCorrect: true });
  assert.equal(read('a').autoAdvanceSeconds, 1.5);
  assert.equal(read('a').answerHaptics, false);
});
