import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick, reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { api } from '../src/api/request';
import { useAccounts } from '../src/components/accounts/useAccounts';
import { sortStudents, studentFilters, userParams, type StudentRow } from '../src/components/accounts/accounts';

async function accountRouter(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/users', '/admins', '/dashboard'].map(path => ({ path, component: {} }))
  });
  await router.push(path);
  return router;
}

test('account filters use the displayed Shanghai registration day and preserve all server filters', () => {
  assert.equal(userParams(studentFilters()).size, 0);
  const qs = userParams({ status: 'inactive', nicknameStatus: 'normal', recentActive: 'inactive30', dates: ['2026-02-01', '2026-02-28'] });
  assert.equal(qs.get('status'), 'inactive');
  assert.equal(qs.get('nicknameStatus'), 'normal');
  assert.equal(qs.get('recentActive'), 'inactive30');
  assert.equal(new Date(qs.get('registeredStartAt')!).toISOString(), '2026-01-31T16:00:00.000Z');
  assert.equal(new Date(qs.get('registeredEndAt')!).toISOString(), '2026-02-28T15:59:59.999Z');
});

test('sorting never mutates server order and users without activity stay at the end', () => {
  const rows = [
    { id: 'a', lastActiveAt: null, answerCount: 0 },
    { id: 'b', lastActiveAt: '2026-05-03', answerCount: 8 },
    { id: 'c', lastActiveAt: '2026-05-02', answerCount: 20 }
  ] as StudentRow[];
  assert.deepEqual(sortStudents(rows, 'answerCount', false).map(item => item.id), ['c', 'b', 'a']);
  assert.deepEqual(sortStudents(rows, 'lastActiveAt', false).map(item => item.id), ['b', 'c', 'a']);
  assert.deepEqual(sortStudents(rows, 'lastActiveAt', true).map(item => item.id), ['c', 'b', 'a']);
  assert.deepEqual(sortStudents(rows, '', false).map(item => item.id), ['a', 'b', 'c']);
});

test('account filtering invalidates selection targets on search, cancels stale reads and restores page one', async t => {
  const requests: Array<{ url: string; signal: AbortSignal; resolve: (data: unknown) => void }> = [];
  t.mock.method(api, 'get', (url: string, options: RequestInit) => new Promise(resolve => {
    requests.push({ url, signal: options.signal!, resolve });
  }));
  const filters = reactive(studentFilters());
  const router = await accountRouter('/users?keyword=读书');
  const scope = effectScope();
  t.after(() => scope.stop());
  const list = scope.run(() => useAccounts('users', router, () => userParams(filters)))!;
  assert.equal(new URLSearchParams(requests[0].url.split('?')[1]).get('keyword'), '读书');
  list.page.value = 3;
  await nextTick();
  assert.match(requests[1].url, /page=3/);
  filters.status = 'active';
  await nextTick();
  assert.equal(list.page.value, 1);
  assert.equal(requests[1].signal.aborted, true);
  assert.match(requests[2].url, /status=active/);
  requests[2].resolve({ rows: [{ id: 'latest' }], meta: { pages: 1 } });
  await nextTick();
  requests[1].resolve({ rows: [], meta: { pages: 3 } });
  await nextTick();
  assert.equal(list.result.value?.rows[0].id, 'latest');
  assert.equal(list.busy.value, false);
  list.search.value = '新';
  assert.equal(list.busy.value, true);
  await router.push('/users?keyword=另一个人');
  await nextTick();
  assert.equal(list.search.value, '另一个人');
  scope.stop();
  assert.equal(requests.at(-1)?.signal.aborted, true);
});

test('when admins shrink to a single page, reload clamps and recovers from network errors', async t => {
  const calls: string[] = [];
  t.mock.method(api, 'get', async (url: string) => {
    calls.push(url);
    if (calls.length === 1) throw new Error('网络错误');
    return { rows: [{ id: 'single' }], meta: { pages: 1, total: 1 } };
  });
  const scope = effectScope();
  t.after(() => scope.stop());
  const router = await accountRouter('/admins');
  const list = scope.run(() => useAccounts('admins', router))!;
  await nextTick();
  assert.equal(list.error.value, '网络错误');
  list.page.value = 3;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(list.page.value, 1);
  assert.match(calls.at(-1)!, /admin\/admins\?page=1/);
  assert.equal(list.error.value, '');
  assert.equal(list.result.value?.rows[0].id, 'single');
  list.search.value = 'local-only';
  list.applySearch();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(calls.at(-1)!, /keyword=local-only/);
  assert.equal(router.currentRoute.value.fullPath, '/admins');
});

for (const kind of ['users', 'admins'] as const) {
  test(kind + ' frees the incoming keyword after reset and allows the exact same search again', async t => {
    const terms: (string | null)[] = [];
    t.mock.method(api, 'get', async (url: string) => {
      terms.push(new URLSearchParams(url.split('?')[1]).get('keyword'));
      return { rows: [], meta: { pages: 0, total: 0 } };
    });
    const link = '/' + kind + '?keyword=abc&keep=1#list';
    const router = await accountRouter(link);
    const scope = effectScope();
    t.after(() => scope.stop());
    const list = scope.run(() => useAccounts(kind, router))!;
    list.search.value = '';
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(router.currentRoute.value.fullPath, '/' + kind + '?keep=1#list');
    await router.push(link);
    assert.equal(list.search.value, 'abc');
    assert.deepEqual(terms, ['abc', null, 'abc']);
    list.search.value = 'new term';
    list.applySearch();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(router.currentRoute.value.query.keyword, 'new term');
    assert.equal(router.currentRoute.value.query.keep, '1');
    assert.equal(router.currentRoute.value.hash, '#list');
    await router.push('/dashboard?keyword=other');
    list.applySearch();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(router.currentRoute.value.fullPath, '/dashboard?keyword=other');
  });
}
