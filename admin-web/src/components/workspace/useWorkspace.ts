import { computed, onMounted, onScopeDispose, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../../api/request';
import { useAuthStore } from '../../stores/auth';
import type { SubjectNode } from './types';

type Selection = { subjectId?: string; bankId?: string };

export function useWorkspace() {
  const route = useRoute();
  const router = useRouter();
  const auth = useAuthStore();
  const key = 'qanda-desk-selection-' + auth.user.id;
  const subjects = shallowRef<SubjectNode[]>([]);
  const selection = shallowRef<Selection>({});
  const subject = computed(() => subjects.value.find((item) => item.id === selection.value.subjectId));
  const bank = computed(() => subject.value?.banks.find((item) => item.id === selection.value.bankId));
  const revision = shallowRef(0);
  const loading = shallowRef(true);
  const error = shallowRef('');
  let active: AbortController | undefined;

  function initial(): Selection {
    const { subjectId, bankId } = route.query;
    if (typeof subjectId === 'string' || typeof bankId === 'string') {
      return { subjectId: String(subjectId || ''), bankId: String(bankId || '') };
    }
    try {
      return JSON.parse(localStorage.getItem(key) || '{}') || {};
    } catch {
      return {};
    }
  }

  function locate(target: Selection, push = false, exitSearch = false) {
    const rows = subjects.value;
    const byBank = target.bankId && rows.find((row) => row.banks.some((b) => b.id === target.bankId));
    const owner = byBank || rows.find((row) => row.id === target.subjectId);
    const fallback = owner ? undefined : rows.find((row) => row.banks.some((b) => b.questionCount));
    const subjectId = (owner || fallback || rows[0])?.id;
    const bankId = byBank ? target.bankId : fallback?.banks.find((b) => b.questionCount)?.id;
    selection.value = { subjectId, bankId };
    try {
      localStorage.setItem(key, JSON.stringify(selection.value));
    } catch {
      /* URL still records the selection. */
    }
    const searching = route.query.q != null || route.query.kind != null;
    // A global search has no bank destination until the administrator picks one.
    if (searching && !exitSearch) return;
    if (searching || route.query.subjectId !== subjectId || route.query.bankId !== bankId) {
      const query = { ...route.query, subjectId, bankId, q: undefined, kind: undefined };
      void router[push ? 'push' : 'replace']({ path: '/workspace', query });
    }
  }
  watch(
    () => [route.query.subjectId, route.query.bankId],
    () => {
      if (route.path === '/workspace' && revision.value) locate(initial());
    }
  );

  async function refresh(target?: Selection) {
    active?.abort();
    const { signal } = (active = new AbortController());
    loading.value = true;
    error.value = '';
    try {
      const rows = await api.get<SubjectNode[]>('/admin/tree', { signal });
      if (signal.aborted) return;
      subjects.value = rows;
      locate(target || (revision.value ? selection.value : initial()), false, Boolean(target));
      revision.value++;
    } catch (cause) {
      if (!signal.aborted) error.value = cause instanceof Error ? cause.message : '目录加载失败';
    } finally {
      if (!signal.aborted) loading.value = false;
    }
  }
  onMounted(() => refresh());
  onScopeDispose(() => active?.abort());
  return { subjects, subject, bank, revision, loading, error, locate, refresh };
}
