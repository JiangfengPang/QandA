import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick } from 'vue';
import { api } from '../src/api/request';
import { useAuditLogs } from '../src/components/system/useAuditLogs';
import { queueTotals, useSystemStatus } from '../src/components/system/useSystemStatus';

const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('audit date ranges use the same calendar days as displayed logs, reset paging and ignore stale results', async t => {
  const calls: Array<{ query: URLSearchParams; signal: AbortSignal; resolve: (value: unknown) => void }> = [];
  t.mock.method(api, 'get', (url: string, options: RequestInit) => new Promise(resolve => {
    calls.push({ query: new URLSearchParams(url.split('?')[1]), signal: options.signal!, resolve });
  }));
  const scope = effectScope();
  t.after(() => scope.stop());
  const logs = scope.run(useAuditLogs)!;
  logs.page.value = 3;
  await nextTick();
  assert.equal(calls[1].query.get('page'), '3');
  logs.dateRange.value = ['2026-12-01', '2026-12-05'];
  logs.action.value = 'LOGIN';
  await nextTick();
  assert.equal(calls[1].signal.aborted, true);
  assert.deepEqual(Object.fromEntries(calls[2].query), {
    page: '1', pageSize: '20', action: 'LOGIN',
    startAt: '2026-12-01T00:00:00.000+08:00',
    endAt: '2026-12-05T23:59:59.999+08:00'
  });
  calls[2].resolve({ rows: [], meta: { total: 1, pages: 1 } });
  calls[1].resolve({ rows: [], meta: { total: 100, pages: 5 } });
  await flush();
  assert.equal(logs.result.value?.meta.total, 1);
  logs.keyword.value = '管理员';
  await nextTick();
  assert.equal(logs.loading.value, true);
  logs.reset();
  await nextTick();
  assert.deepEqual(Object.fromEntries(calls[3].query), { page: '1', pageSize: '20' });
  assert.equal(logs.filtered.value, false);
  scope.stop();
  assert.equal(calls[3].signal.aborted, true);
});

test('both queues contribute to totals and waiting tasks include retries', () => {
  const totals = queueTotals({
    counts: { pending: 2, retrying: 4, processed: 8 },
    sessionCounts: { pending: 1, retrying: 3, processed: 5, processing: 6, failed: 2 },
    recentFiveMinutes: { created: 1, processed: 2 },
    failedReasonsTop10: []
  });
  assert.deepEqual(totals, { pending: 10, processing: 6, processed: 13, failed: 2 });
});

test('controls await server confirmation, serialize changes and ignore cached control values in health checks', async t => {
  let server = { userLoginDisabled: false, practiceAnswerWorkerPaused: false };
  let commit!: () => void;
  t.mock.method(api, 'get', async (url: string) => url.endsWith('/controls') ? server : {
    controls: { userLoginDisabled: false, practiceAnswerWorkerPaused: true }
  });
  const writes = t.mock.method(api, 'put', (_: string, patch: Partial<typeof server>) => new Promise(resolve => {
    commit = () => {
      server = { ...server, ...patch };
      resolve(server);
    };
  }));
  const scope = effectScope();
  t.after(() => scope.stop());
  const status = scope.run(useSystemStatus)!;
  await flush();
  const change = status.save('userLoginDisabled', true);
  assert.equal(status.saving.value, 'userLoginDisabled');
  assert.equal(status.controls.value?.userLoginDisabled, false);
  assert.equal(await status.save('practiceAnswerWorkerPaused', true), false);
  assert.equal(writes.mock.callCount(), 1);
  commit();
  assert.equal(await change, true);
  await flush();
  assert.deepEqual(status.controls.value, { userLoginDisabled: true, practiceAnswerWorkerPaused: false });
  assert.equal(status.busy.value, false);
});

test('a failed controls request cannot accidentally enable switches, and health failure can be retried separately', async t => {
  let offline = true;
  t.mock.method(api, 'get', async (url: string) => {
    if (offline || url.endsWith('/health')) throw new Error('暂不可用');
    return { userLoginDisabled: false, practiceAnswerWorkerPaused: true };
  });
  const writes = t.mock.method(api, 'put', async () => assert.fail('no writes expected'));
  const scope = effectScope();
  t.after(() => scope.stop());
  const status = scope.run(useSystemStatus)!;
  await flush();
  assert.equal(status.controlError.value, '暂不可用');
  assert.equal(await status.save('userLoginDisabled', true), false);
  assert.equal(writes.mock.callCount(), 0);
  offline = false;
  await status.refresh();
  assert.equal(status.controlError.value, '');
  assert.equal(status.controls.value?.practiceAnswerWorkerPaused, true);
  assert.equal(status.healthError.value, '暂不可用');
});
