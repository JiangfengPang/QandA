import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick } from 'vue';
import { api } from '../src/api/request';
import { noticeDraft, noticeIssue, noticePayload, type Notice } from '../src/components/notices/notice';
import { useNotices } from '../src/components/notices/useNotices';

test('creating a notice checks the same required fields as the server and publishes only a complete draft', () => {
  const draft = noticeDraft();
  assert.equal(noticeIssue(draft)?.field, 'title');
  draft.title = ' 题库维护 ';
  draft.categoryLabel = '   ';
  assert.equal(noticeIssue(draft)?.field, 'categoryLabel');
  draft.categoryLabel = '课程';
  assert.equal(noticeIssue(draft)?.field, 'summary');
  draft.summary = ' 本周更新 ';
  draft.content = ' \n ';
  assert.equal(noticeIssue(draft)?.field, 'content');
  draft.content = '    print(3)\n\n- 列表\n  - 子项\n';
  assert.equal(noticeIssue(draft), undefined);
  assert.deepEqual(noticePayload(draft), {
    title: '题库维护', categoryLabel: '课程', summary: '本周更新', content: draft.content,
    isPublished: true, isPinned: false, publisher: 'QandA 管理员', publishedAt: ''
  });
});

test('editing or pinning a notice preserves Markdown blocks, images, publisher and publication date', () => {
  const row: Notice = {
    id: 'n', title: '学习资料', categoryLabel: '资料', category: '资料', summary: '介绍', publisher: '教研室',
    isPublished: true, isPinned: false, publishedAt: '2025-12-02 09:30', updatedAt: '2025-12-02 12:10',
    readCount: 20, content: ['## 使用说明', '', '1. 第一步', '   - 说明', '', '![图示](/uploads/markdown/sample.png)']
  };
  const draft = noticeDraft(row);
  draft.isPinned = true;
  const payload = noticePayload(draft, row);
  assert.equal(row.isPinned, false);
  assert.equal(payload.isPinned, true);
  assert.equal(payload.content, row.content.join('\n'));
  assert.equal(payload.publisher, row.publisher);
  assert.equal(payload.publishedAt, row.publishedAt);
});

test('notice list ignores stale search results and returns to page one after publishing', async t => {
  const requests: Array<{ url: string; signal: AbortSignal; resolve: (value: unknown) => void }> = [];
  t.mock.method(api, 'get', (url: string, options: RequestInit) => new Promise(resolve => {
    requests.push({ url, signal: options.signal!, resolve });
  }));
  const scope = effectScope();
  t.after(() => scope.stop());
  const list = scope.run(useNotices)!;
  list.search.value = 'a & b';
  list.applySearch();
  await nextTick();
  assert.ok(requests[0].signal.aborted);
  assert.equal(new URL(requests[1].url, 'http://localhost').searchParams.get('keyword'), 'a & b');
  requests[1].resolve({ rows: [{ id: 'correct' }], categoryOptions: ['初一'], meta: { pages: 3 } });
  requests[0].resolve({ rows: [{ id: 'old' }] });
  await nextTick();
  assert.equal(list.data.value?.rows[0].id, 'correct');
  assert.ok(list.categories.value.includes('初一'));
  list.page.value = 3;
  await nextTick();
  requests[2].resolve({ meta: { pages: 2 } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(list.page.value, 2);
  list.showLatest();
  await nextTick();
  assert.equal(list.page.value, 1);
  assert.equal(list.search.value, '');
  assert.doesNotMatch(requests.at(-1)!.url, /keyword/);
  scope.stop();
  assert.ok(requests.at(-1)!.signal.aborted);
});
