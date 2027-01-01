import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import type { Router } from 'vue-router';
import { api } from '../../api/request';
import type { AdminAccount, StudentRow, Summary } from './accounts';

type Meta = { total: number; pages: number };
type AccountPages = {
  users: { rows: StudentRow[]; meta: Meta; summary: Summary };
  admins: { rows: AdminAccount[]; meta: Meta };
};

export function useAccounts<K extends keyof AccountPages>(
  kind: K,
  router: Router,
  filters: () => URLSearchParams = () => new URLSearchParams()
) {
  const page = shallowRef(1);
  const size = shallowRef(20);
  const search = shallowRef('');
  const keyword = shallowRef('');
  const result = shallowRef<AccountPages[K]>();
  const error = shallowRef('');
  const loading = shallowRef(false);
  const pending = computed(() => keyword.value !== search.value.trim());
  const busy = computed(() => pending.value || loading.value);
  const query = computed(() => filters().toString());
  const filtered = computed(() => !!search.value.trim() || !!query.value);
  let active: AbortController | undefined;
  let disposed = false;

  function applySearch() {
    keyword.value = search.value.trim();
    const { path, query, hash } = router.currentRoute.value;
    // Keep an incoming quick-search link in sync without adding manually
    // entered account names or email addresses to otherwise clean URLs.
    if (path !== '/' + kind || query.keyword === undefined || query.keyword === keyword.value) return;
    void router.replace({ query: { ...query, keyword: keyword.value || undefined }, hash });
  }

  watch(() => router.currentRoute.value.query.keyword, value => {
    if (router.currentRoute.value.path !== '/' + kind) return;
    search.value = typeof value === 'string' ? value : '';
    keyword.value = search.value.trim();
  }, { immediate: true });

  watch(search, (_, __, clean) => {
    if (!pending.value) return;
    if (!search.value.trim()) return applySearch();
    const timer = setTimeout(applySearch, 240);
    clean(() => clearTimeout(timer));
  });

  watch([size, query, keyword], () => { page.value = 1; }, { flush: 'sync' });

  async function reload() {
    if (disposed) return;
    active?.abort();
    const { signal } = (active = new AbortController());
    loading.value = true;
    error.value = '';
    const params = new URLSearchParams(query.value);
    params.set('page', String(page.value));
    params.set('pageSize', String(size.value));
    if (keyword.value) params.set('keyword', keyword.value);
    try {
      const next = await api.get<AccountPages[K]>('/admin/' + kind + '?' + params, { signal });
      if (signal.aborted) return;
      const last = Math.max(next.meta.pages, 1);
      if (page.value > last) {
        page.value = last;
        return;
      }
      result.value = next;
    } catch (cause) {
      if (signal.aborted) return;
      result.value = undefined;
      error.value = cause instanceof Error ? cause.message : '账号列表加载失败';
    } finally {
      if (!signal.aborted) loading.value = false;
    }
  }

  watch([page, size, keyword, query], reload, { immediate: true });
  onScopeDispose(() => {
    disposed = true;
    active?.abort();
  });
  return { search, applySearch, page, size, filtered, result, busy, error, reload };
}
