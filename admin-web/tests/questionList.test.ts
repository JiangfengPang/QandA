import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick, ref } from 'vue';
import { api } from '../src/api/request';
import { answerText, questionTitle, useQuestions } from '../src/components/workspace/useQuestions';
import type { QuestionRow } from '../src/components/workspace/types';

test('search locks stale rows immediately and ignores late responses after a filter change', async t => {
  const requests: Array<{ url: string; signal: AbortSignal; resolve: (data: unknown) => void }> = [];
  t.mock.method(api, 'get', (url: string, options: RequestInit) => new Promise(resolve => {
    requests.push({ url, signal: options.signal!, resolve });
  }));
  const scope = effectScope();
  t.after(() => scope.stop());
  const list = scope.run(() => useQuestions('bank1', () => 1))!;
  list.type.value = 'judge';
  await nextTick();
  assert.equal(requests[0].signal.aborted, true);
  assert.match(requests[1].url, /bankId=bank1&type=judge/);
  requests[1].resolve({ counts: { judge: 1, fill: 2 }, rows: [{ id: 'correct' }], meta: { total: 1, pages: 1 } });
  await nextTick();
  requests[0].resolve({ counts: {}, rows: [], meta: { total: 0, pages: 0 } });
  await nextTick();
  assert.equal(list.result.value?.rows[0].id, 'correct');
  assert.deepEqual(list.filters.value.map(f => f.count), [3, 1, 2]);
  assert.equal(list.busy.value, false);
  list.search.value = '新题干';
  assert.equal(list.busy.value, true);
  list.search.value = '';
  assert.equal(list.busy.value, false);
});

test('deleting the only item on the last page restores a valid page and retains the filter', async t => {
  const revision = ref(1);
  const scope = effectScope();
  t.after(() => scope.stop());
  const urls: string[] = [];
  t.mock.method(api, 'get', async (url: string) => {
    urls.push(url);
    const total = revision.value === 1 ? 21 : 20;
    return { counts: { single: total }, rows: [], meta: { total, pages: Math.ceil(total / 20) } };
  });
  const list = scope.run(() => useQuestions(undefined, () => revision.value))!;
  list.type.value = 'single';
  list.page.value = 2;
  await nextTick();
  revision.value++;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(list.page.value, 1);
  assert.match(urls.at(-1)!, /page=1&pageSize=20&type=single/);
  assert.equal(list.result.value?.meta.total, 20);
});

test('question previews distinguish synonyms, separate blanks and reading subquestions', () => {
  const row = { type: 'fill', answerJson: ['solar', 'sun'] } as QuestionRow;
  assert.equal(answerText(row), 'solar / sun');
  assert.equal(answerText({ ...row, answerJson: [['solar', 'sun'], ['moon']] }), 'solar / sun；moon');
  assert.equal(answerText({ ...row, type: 'short', answerJson: ['AC\n  原因二。'] }), 'AC\n  原因二。');
  assert.equal(questionTitle({ ...row, type: 'reading', stem: '共用题干', rawJson: { readingQuestion: '小题一' } }), '小题一');
});
