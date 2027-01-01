import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { api } from '../../api/request';
import { questionTypes, type QuestionRow } from './types';

type Result = {
  counts: Record<string, number>;
  rows: QuestionRow[];
  meta: { total: number; pages: number };
};

export function useQuestions(bankId: string | undefined, revision: () => number, initialKeyword = '', initialType = '') {
  const search = shallowRef(initialKeyword.trim());
  const keyword = shallowRef(search.value);
  const type = shallowRef(initialType);
  const page = shallowRef(1);
  const size = shallowRef(20);
  const result = shallowRef<Result>();
  const error = shallowRef('');
  const pending = shallowRef(false);
  const filters = computed(() => {
    const counts = result.value?.counts ?? {};
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return [
      { type: '', label: '全部题目', count: total },
      ...Object.entries(questionTypes)
        .filter(([key]) => key === type.value || counts[key])
        .map(([key, label]) => ({ type: key, label, count: counts[key] || 0 }))
    ];
  });

  watch(search, (value, _, clean) => {
    if (keyword.value === value.trim()) return;
    const timer = setTimeout(() => {
      keyword.value = value.trim();
      page.value = 1;
    }, 220);
    clean(() => clearTimeout(timer));
  });
  watch(
    [size, type],
    () => {
      page.value = 1;
    },
    { flush: 'sync' }
  );

  let active: AbortController | undefined;
  async function load() {
    active?.abort();
    const { signal } = (active = new AbortController());
    pending.value = true;
    error.value = '';
    const query = new URLSearchParams({ page: String(page.value), pageSize: String(size.value) });
    if (bankId) query.set('bankId', bankId);
    if (keyword.value) query.set('keyword', keyword.value);
    if (type.value) query.set('type', type.value);
    try {
      const data = await api.get<Result>('/admin/questions?' + query, { signal });
      if (signal.aborted) return;
      const last = Math.max(1, data.meta.pages);
      if (page.value > last) {
        page.value = last;
        return;
      }
      result.value = data;
    } catch (cause) {
      if (!signal.aborted) error.value = cause instanceof Error ? cause.message : '题目加载失败';
    } finally {
      if (!signal.aborted) pending.value = false;
    }
  }
  watch([keyword, type, page, size, revision], load, { immediate: true });
  onScopeDispose(() => active?.abort());
  function clear() {
    search.value = keyword.value = type.value = '';
    page.value = 1;
  }
  // While input is being debounced the rendered rows still belong to the previous query.
  const busy = computed(() => pending.value || keyword.value !== search.value.trim());
  return { search, keyword, type, page, size, result, filters, busy, error, load, clear };
}

export function questionTitle(row: QuestionRow) {
  return String((row.type === 'reading' && row.rawJson?.readingQuestion) || row.stem);
}

export function answerText(row: QuestionRow) {
  if (row.type === 'python') return '查看文档';
  const answers = row.answerJson;
  if (row.type === 'judge') {
    const label = answers[0];
    if (label === 'A' || label === 'B') return label === 'A' ? '正确' : '错误';
  }
  if (row.type === 'fill') {
    if (answers.some(Array.isArray))
      return answers.map((group) => (Array.isArray(group) ? group.join(' / ') : group)).join('；');
    return answers.join(' / ');
  }
  return answers.join('、');
}
