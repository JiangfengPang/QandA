<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showToast } from 'vant';
import { BookOpen, ChevronRight, CircleCheck, FileText, ListOrdered, SearchX, Shuffle } from '@lucide/vue';
import { ApiError, request } from '../api/request';
import CatalogToolbar from '../components/catalog/CatalogToolbar.vue';
import SubjectDirectory from '../components/catalog/SubjectDirectory.vue';
import { useCatalog } from '../components/catalog/useCatalog';
import { useAuthStore } from '../stores/auth';
import { bankProgress } from '../types/stats';
import '../styles/catalog.css';

type Bank = {
  id: string;
  name: string;
  questionCount: number;
  gradedQuestionCount?: number;
  answeredCount: number;
  correctCount: number;
  accuracy: number;
  wrongQuestionCount: number;
};

const route = useRoute();
const router = useRouter();
const { subjects, requestedSubject, loading, error, search, keyword, loadSubjects } = useCatalog();
const subjectLinks = computed(() => subjects.value.map(subject => ({
  ...subject,
  detail: `${subject.bankCount} 个单元`
})));
const auth = useAuthStore();
const storageKey = computed(() => auth.user?.id ? `qanda:library:subject:${auth.user.id}` : '');
const rememberedId = shallowRef('');
watch(storageKey, key => {
  try {
    rememberedId.value = key ? localStorage.getItem(key) || '' : '';
  } catch {
    rememberedId.value = '';
  }
}, { immediate: true });

const selectedId = computed(() => requestedSubject.value?.id
  || subjects.value.find(subject => subject.id === rememberedId.value)?.id
  || subjects.value[0]?.id || '');

watch(selectedId, id => {
  if (!id || id === rememberedId.value || !storageKey.value) return;
  rememberedId.value = id;
  try {
    localStorage.setItem(storageKey.value, id);
  } catch {
    // Storage may be disabled. Switching subjects still works in this view.
  }
});
const bankRows = shallowRef<Bank[]>([]);
const banks = computed(() => bankRows.value.map(bank => {
  const chapter = bank.name.match(/^(\d{1,3})-(\p{Script=Han}.*)$/u);
  return { ...bank, ...bankProgress(bank), number: chapter?.[1], title: chapter?.[2] || bank.name };
}));
const loadingBanks = shallowRef(false);
const banksError = shallowRef('');
const total = computed(() => banks.value.reduce((sum, bank) => sum + bank.questionCount, 0));
const graded = computed(() => banks.value.reduce((sum, bank) => sum + bank.graded, 0));
const answered = computed(() => banks.value.reduce((sum, bank) => sum + bank.answeredCount, 0));
const accuracy = computed(() => {
  const correct = banks.value.reduce((sum, bank) => sum + bank.correctCount, 0);
  return answered.value ? Math.round(correct / answered.value * 100) : 0;
});

const filters = [
  { id: 'all', label: '全部单元' },
  { id: 'unfinished', label: '未完成' },
  { id: 'wrong', label: '有错题' }
];
const filter = computed(() => filters.find(item => item.id === route.query.filter)?.id || 'all');
const visibleBanks = computed(() => banks.value
  .filter(bank => {
    if (filter.value === 'unfinished' && !bank.unfinished) return false;
    if (filter.value === 'wrong' && !bank.wrongQuestionCount) return false;
    return bank.name.toLowerCase().includes(keyword.value);
  }));

watch([selectedId, subjects], async ([id], [previous], onCleanup) => {
  const refresh = id === previous && !loadingBanks.value && !banksError.value;
  if (!refresh) bankRows.value = [];
  banksError.value = '';
  loadingBanks.value = !!id && !refresh;
  if (!id) return;
  const controller = new AbortController();
  const { signal } = controller;
  onCleanup(() => controller.abort());
  try {
    const result = await request<Bank[]>(`/subjects/${id}/banks`, { signal });
    if (!signal.aborted) bankRows.value = result;
  } catch (cause) {
    if (signal.aborted) return;
    if (refresh && !(cause instanceof ApiError && cause.status === 404)) {
      showToast('单元更新失败，仍显示上次的内容');
    } else {
      bankRows.value = [];
      banksError.value = cause instanceof Error ? cause.message : '单元加载失败';
    }
  } finally {
    if (!signal.aborted) loadingBanks.value = false;
  }
});

function practiceLink(order: 'sequence' | 'random') {
  return {
    name: 'practice',
    params: { bankId: selectedId.value },
    query: { scope: 'subject', subjectId: selectedId.value, order }
  };
}

function clearFilters() {
  void router.replace({ query: { ...route.query, filter: undefined, q: undefined } });
}
</script>

<template>
  <section class="study-page">
    <SubjectDirectory page="library" :subjects="subjectLinks" :selected-id="selectedId">
      <template #meta>
        <template v-if="!loadingBanks && !banksError">
          <span>共 {{ total }} 题</span>
          <span v-if="graded && graded < total">已做 {{ answered }} / {{ graded }} 道可判分题</span>
          <span v-else-if="graded">已做 {{ answered }} 题</span>
          <span v-else-if="total">自主复习，不计进度</span>
          <span v-if="answered">正确率 {{ accuracy }}%</span>
        </template>
      </template>
      <template v-if="total" #actions>
        <RouterLink :to="practiceLink('sequence')" class="study-button study-button--primary">
          <ListOrdered :size="17" aria-hidden="true" />顺序练习
        </RouterLink>
        <RouterLink :to="practiceLink('random')" class="study-button">
          <Shuffle :size="17" aria-hidden="true" />随机练习
        </RouterLink>
        <RouterLink :to="{ name: 'memorize', params: { subjectId: selectedId } }" class="study-button">
          <BookOpen :size="17" aria-hidden="true" />背题模式
        </RouterLink>
      </template>

      <div v-if="loading || loadingBanks" class="catalog-notice" role="status">
        <van-loading type="spinner" size="22">正在加载题库…</van-loading>
      </div>
      <div v-else-if="error || banksError" class="catalog-notice" role="alert">
        <p>{{ error || banksError }}</p>
        <button type="button" class="study-button" @click="loadSubjects()">重新加载</button>
      </div>
      <div v-else-if="!banks.length" class="catalog-notice" role="status">
        <BookOpen aria-hidden="true" :size="36" />
        <h3>{{ subjects.length ? '这个科目还没有单元' : '还没有可练习的科目' }}</h3>
        <p v-if="subjects.length > 1">可以切换到其他科目练习。</p>
      </div>
      <template v-else>
        <CatalogToolbar v-model="search" label="搜索单元" :result-count="visibleBanks.length">
          <RouterLink
            v-for="item in filters"
            :key="item.id"
            :to="{ query: { ...route.query, filter: item.id === 'all' ? undefined : item.id } }"
            :aria-current="filter === item.id ? 'true' : 'false'"
          >
            {{ item.label }}
            <small v-if="item.id === 'all'">{{ banks.length }}</small>
          </RouterLink>
        </CatalogToolbar>
        <ul v-if="visibleBanks.length" class="unit-list" aria-label="单元列表">
          <li v-for="bank in visibleBanks" :key="bank.id">
            <component
              :is="bank.questionCount ? 'RouterLink' : 'div'"
              :to="bank.questionCount ? { name: 'practice', params: { bankId: bank.id } } : undefined"
              class="unit-row"
            >
              <span v-if="bank.number" class="unit-number">{{ bank.number }}</span>
              <FileText v-else class="unit-file" :size="18" aria-hidden="true" />
              <strong class="unit-name">{{ bank.title }}</strong>
              <span v-if="bank.answeredCount || bank.wrongQuestionCount || bank.graded < bank.questionCount" class="unit-detail">
                <span v-if="bank.graded < bank.questionCount">共 {{ bank.questionCount }} 题</span>
                <span v-if="bank.wrongQuestionCount" class="unit-wrongs">{{ bank.wrongQuestionCount }} 道错题</span>
                <span v-if="bank.answeredCount">正确率 {{ bank.accuracy }}%</span>
              </span>
              <span class="unit-count">
                <CircleCheck
                  v-if="bank.completed"
                  class="unit-complete"
                  :size="16"
                  aria-hidden="true"
                />
                <template v-if="!bank.questionCount">暂无题目</template>
                <template v-else-if="!bank.graded">自主复习</template>
                <template v-else-if="bank.answeredCount || bank.graded < bank.questionCount">已做 {{ bank.answeredCount }} / {{ bank.graded }} 题</template>
                <template v-else>{{ bank.questionCount }} 题</template>
              </span>
              <ChevronRight v-if="bank.questionCount" class="unit-arrow" :size="18" aria-hidden="true" />
            </component>
          </li>
        </ul>
        <div v-else class="catalog-notice" role="status">
          <SearchX :size="33" aria-hidden="true" />
          <h3 v-if="keyword">没有找到匹配的单元</h3>
          <h3 v-else-if="!total">这个科目还没有题目</h3>
          <h3 v-else-if="filter === 'wrong'">这个科目还没有错题</h3>
          <h3 v-else>{{ graded ? '所有可判分题目都已完成' : '这个科目没有需要判分的题目' }}</h3>
          <button type="button" class="study-button" @click="clearFilters">查看全部单元</button>
        </div>
      </template>
    </SubjectDirectory>
  </section>
</template>

<style scoped>
.unit-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.unit-list li {
  content-visibility: auto;
  contain-intrinsic-size: auto 68px;
  border-bottom: 1px solid var(--line);
}

.unit-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto minmax(74px, auto) 20px;
  align-items: center;
  gap: 18px;
  min-height: 68px;
  padding: 15px 5px;
  color: var(--muted);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

a.unit-row {
  color: var(--ink);
}

.unit-row:focus-visible {
  outline-offset: -3px;
}

.unit-number {
  min-width: 18px;
  color: var(--muted);
  font-size: 15px;
  text-align: center;
}

.unit-complete {
  color: #0e8666;
  vertical-align: middle;
  margin-right: 4px;
}

.unit-file {
  color: #8b99ae;
}

.unit-name {
  font-size: 16px;
  font-weight: 550;
  overflow-wrap: anywhere;
}

.unit-detail {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 16px;
  color: var(--muted);
  font-size: 13px;
}

.unit-wrongs {
  color: #b33d24;
}

.unit-count {
  grid-column: 4;
  color: var(--muted);
  text-align: right;
}

.unit-arrow {
  color: #8795ac;
}

a.unit-row:hover,
a.unit-row:focus-visible {
  color: var(--accent);
  background: var(--wash);
}

.unit-row:hover .unit-arrow {
  color: var(--accent);
}

@media (max-width: 960px) {
  .unit-row {
    grid-template-columns: auto minmax(0, 1fr) auto 18px;
    gap: 5px 12px;
    min-height: 65px;
    padding-inline: 1px;
  }

  .unit-detail {
    grid-column: 2 / 4;
    grid-row: 2;
  }

  .unit-count {
    grid-column: 3;
    font-size: 13px;
  }

  .unit-arrow {
    grid-column: 4;
  }
}
</style>
