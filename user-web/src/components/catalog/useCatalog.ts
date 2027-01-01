import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showToast } from 'vant';
import { request } from '../../api/request';
import { usePageResume } from '../../composables/usePageResume';

type Subject = { id: string; name: string; color?: string | null; bankCount: number };

export function useCatalog() {
  const router = useRouter();
  const route = useRoute();
  const subjects = shallowRef<Subject[]>([]);
  const loading = shallowRef(true);
  const error = shallowRef('');
  const requestedId = computed(() => String(route.params.subjectId || route.query.subjectId || ''));
  const requestedSubject = computed(() => subjects.value.find(row => row.id === requestedId.value));
  const search = computed({
    get: () => typeof route.query.q === 'string' ? route.query.q : '',
    set: (q: string) => {
      void router.replace({ query: { ...route.query, q: q || undefined } });
    }
  });
  const keyword = computed(() => search.value.trim().toLowerCase());

  let controller: AbortController | undefined;

  async function loadSubjects() {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    loading.value = loading.value || !!error.value;
    error.value = '';
    try {
      const rows = await request<Subject[]>('/subjects', { signal });
      if (signal.aborted) return;
      subjects.value = rows;
      if (requestedId.value && !requestedSubject.value) {
        // 后台已下架当前科目。兼容历史链接，并保留搜索和筛选条件。
        void router.replace({
          name: route.name === 'banks' ? 'library' : route.name!,
          query: { ...route.query, subjectId: undefined }
        });
      }
    } catch (cause) {
      if (signal.aborted) return;
      if (loading.value) error.value = cause instanceof Error ? cause.message : '科目加载失败';
      else showToast('科目更新失败，仍显示上次的内容');
    } finally {
      if (!signal.aborted) loading.value = false;
    }
  }

  onMounted(loadSubjects);
  usePageResume(loadSubjects);
  onBeforeUnmount(() => controller?.abort());

  return { subjects, requestedSubject, loading, error, search, keyword, loadSubjects };
}
