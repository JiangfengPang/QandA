import { computed, shallowRef, watch } from 'vue';
import { api } from '../../api/request';

export type AuditRow = {
  id: string;
  action: string;
  summary: string;
  title?: string;
  method: string;
  path: string;
  targetType?: string | null;
  targetId?: string | null;
  ipAddress?: string | null;
  statusCode: number;
  durationMs: number;
  createdAt: string;
  admin: { id: string; username: string; nickname: string };
};

type AuditResult = {
  rows: AuditRow[];
  actionOptions: Array<{ value: string; label: string }>;
  meta: { total: number; pages: number };
};

export function useAuditLogs() {
  const keyword = shallowRef('');
  const action = shallowRef('');
  const dateRange = shallowRef<[string, string] | null>(null);
  const page = shallowRef(1);
  const pageSize = shallowRef(20);
  const result = shallowRef<AuditResult>();
  const loading = shallowRef(false);
  const error = shallowRef('');
  const revision = shallowRef(0);
  const filtered = computed(() => Boolean(keyword.value.trim() || action.value || dateRange.value));

  const query = computed(() => {
    const params = new URLSearchParams({ page: String(page.value), pageSize: String(pageSize.value) });
    if (keyword.value.trim()) params.set('keyword', keyword.value.trim());
    if (action.value) params.set('action', action.value);
    // Match the Shanghai calendar dates shown in the log, even outside China.
    if (dateRange.value) {
      params.set('startAt', dateRange.value[0] + 'T00:00:00.000+08:00');
      params.set('endAt', dateRange.value[1] + 'T23:59:59.999+08:00');
    }
    return params.toString();
  });

  function reset() {
    keyword.value = action.value = '';
    dateRange.value = null;
    page.value = 1;
  }

  function refresh() {
    revision.value++;
  }

  watch([keyword, action, dateRange, pageSize], () => { page.value = 1; }, { flush: 'sync' });
  watch([query, revision], ([url, stamp], [lastUrl, lastStamp], cleanup) => {
    const controller = new AbortController();
    const { signal } = controller;
    error.value = '';
    loading.value = true;
    const run = async () => {
      try {
        const data = await api.get<AuditResult>('/admin/audit-logs?' + url, { signal });
        if (signal.aborted) return;
        if (page.value > Math.max(data.meta.pages, 1)) {
          page.value = Math.max(data.meta.pages, 1);
          return;
        }
        result.value = data;
      } catch (cause) {
        if (!signal.aborted) error.value = cause instanceof Error ? cause.message : '操作日志加载失败';
      } finally {
        if (!signal.aborted) loading.value = false;
      }
    };
    const term = keyword.value.trim();
    const typing = term && stamp === lastStamp && new URLSearchParams(lastUrl).get('keyword') !== term;
    const timer = typing ? setTimeout(run, 250) : undefined;
    if (!typing) void run();
    cleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  }, { immediate: true });

  return { keyword, action, dateRange, page, pageSize, result, loading, error, filtered, refresh, reset };
}
