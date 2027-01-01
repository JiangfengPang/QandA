import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { api } from '../../api/request';
import type { NoticeList } from './notice';

export function useNotices() {
  const page = shallowRef(1);
  const size = shallowRef(20);
  const search = shallowRef('');
  const keyword = shallowRef('');
  const error = shallowRef('');
  const pending = shallowRef(false);
  const data = shallowRef<NoticeList>();
  const busy = computed(() => pending.value || keyword.value !== search.value.trim());
  const categories = computed(() => Array.from(new Set(['公告', '维护', '题库', '活动', ...(data.value?.categoryOptions ?? [])])));

  let active: AbortController | undefined;
  async function load() {
    active?.abort();
    const { signal } = (active = new AbortController());
    error.value = '';
    pending.value = true;
    const params = new URLSearchParams({ page: String(page.value), pageSize: String(size.value) });
    if (keyword.value) params.set('keyword', keyword.value);
    try {
      const result = await api.get<NoticeList>('/admin/announcements?' + params, { signal });
      if (signal.aborted) return;
      const last = Math.max(1, result.meta.pages);
      if (page.value > last) {
        page.value = last;
        return;
      }
      data.value = result;
    } catch (cause) {
      if (!signal.aborted) error.value = cause instanceof Error ? cause.message : '公告加载失败';
    } finally {
      if (!signal.aborted) pending.value = false;
    }
  }

  function applySearch() {
    keyword.value = search.value.trim();
    page.value = 1;
  }

  function showLatest() {
    search.value = '';
    if (page.value === 1 && !keyword.value) void load();
    else applySearch();
  }

  watch(search, (value, _, cleanup) => {
    if (value.trim() === keyword.value) return;
    if (!value.trim()) return applySearch();
    const timer = setTimeout(applySearch, 250);
    cleanup(() => clearTimeout(timer));
  });
  watch(size, () => { page.value = 1; }, { flush: 'sync' });
  watch([keyword, page, size], load, { immediate: true });
  onScopeDispose(() => active?.abort());

  return { page, size, search, keyword, data, busy, error, categories, applySearch, showLatest, load };
}
