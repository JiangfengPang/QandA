<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { showConfirmDialog, showToast } from 'vant';
import { ArrowRight, CircleCheck, ListRestart, SearchX, Star, Trash2 } from '@lucide/vue';
import { api, request } from '../api/request';
import CatalogToolbar from '../components/catalog/CatalogToolbar.vue';
import SubjectDirectory from '../components/catalog/SubjectDirectory.vue';
import ReviewQuestions, { type ReviewQuestion } from '../components/catalog/ReviewQuestions.vue';
import { useCatalog } from '../components/catalog/useCatalog';
import { gradedTotal, type StatsPayload } from '../types/stats';
import '../styles/catalog.css';

const route = useRoute();
const { subjects, requestedSubject, loading, error, search, keyword, loadSubjects } = useCatalog();
const stats = shallowRef<StatsPayload>();
const wrongs = shallowRef<ReviewQuestion[]>([]);
const favorites = shallowRef<ReviewQuestion[]>([]);
const loadingReview = shallowRef(false);
const reviewError = shallowRef('');
const removing = shallowRef(false);
let revision = 0;

const mode = computed(() => route.name === 'favorites' ? 'favorites' : 'wrongs');
const favoriteMode = computed(() => mode.value === 'favorites');
const label = computed(() => favoriteMode.value ? '收藏' : '错题');
const subjectLinks = computed(() => {
  const rows = favoriteMode.value ? favorites.value : wrongs.value;
  return subjects.value.map(subject => {
    const count = rows.filter(question => belongsTo(question, subject)).length;
    return {
      ...subject,
      detail: count ? `${count} 道${label.value}` : `暂无${label.value}`,
      count
    };
  });
});

const firstWithQuestions = computed(() => subjectLinks.value.find(subject => subject.count));
const selected = computed(() => requestedSubject.value || firstWithQuestions.value || subjects.value[0]);
const selectedId = computed(() => selected.value?.id || '');
const subjectStats = computed(() => stats.value?.subjectStats.find(row => row.id === selectedId.value));
const practiceSubject = computed(() => subjectStats.value?.totalQuestionCount
  ? subjectStats.value
  : stats.value?.subjectStats.find(subject => subject.totalQuestionCount));
const subjectWrongs = computed(() => wrongs.value.filter(row => belongsTo(row, selected.value)));
const subjectFavorites = computed(() => favorites.value.filter(row => belongsTo(row, selected.value)));
const questions = computed(() => favoriteMode.value ? subjectFavorites.value : subjectWrongs.value);
const results = computed(() => {
  if (!keyword.value) return questions.value;
  return questions.value.filter(item => [item.question, item.stem, item.unitName, item.bankName]
    .some(text => text?.toLowerCase().includes(keyword.value)));
});

const practiceLink = computed(() => {
  const first = questions.value[0];
  if (!first?.bankId) return null;
  return {
    name: 'practice',
    params: { bankId: first.bankId },
    query: {
      reviewMode: favoriteMode.value ? 'favorite' : 'wrong',
      subjectId: selectedId.value,
      from: mode.value
    }
  };
});

function belongsTo(question: ReviewQuestion, subject?: { id: string; name: string }) {
  if (!subject) return false;
  return question.subjectId
    ? question.subjectId === subject.id
    : question.subjectName === subject.name;
}

watch(subjects, async (rows, previous, onCleanup) => {
  const refresh = previous.length > 0 && !loadingReview.value && !reviewError.value;
  loadingReview.value = rows.length > 0 && !refresh;
  reviewError.value = '';
  if (!rows.length) {
    wrongs.value = [];
    favorites.value = [];
    stats.value = undefined;
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  onCleanup(() => controller.abort());
  const requestedRevision = revision;
  // 统计与题目列表独立加载，统计暂不可用时仍能复习。
  void request<StatsPayload>('/practice/stats', { signal }).then(data => {
    if (!signal.aborted) stats.value = data;
  }).catch(() => {
    if (!signal.aborted) stats.value = undefined;
  });
  try {
    const result = await Promise.all([
      request<ReviewQuestion[]>('/practice/wrongs', { signal }),
      request<ReviewQuestion[]>('/practice/favorites', { signal })
    ]);
    if (!signal.aborted && requestedRevision === revision) [wrongs.value, favorites.value] = result;
  } catch (cause) {
    if (signal.aborted) return;
    if (refresh) showToast('复盘记录更新失败，仍显示上次的内容');
    else reviewError.value = cause instanceof Error ? cause.message : '复盘数据加载失败';
  } finally {
    if (!signal.aborted) loadingReview.value = false;
  }
});

async function remove(question?: ReviewQuestion) {
  const subject = selected.value;
  if (!subject || !questions.value.length || removing.value) return;

  const collection = mode.value;
  const rows = favoriteMode.value ? favorites : wrongs;
  const action = question
    ? (favoriteMode.value ? '取消收藏' : '移出错题')
    : `清空${label.value}`;
  const title = question ? `确认${action}？` : `清空「${subject.name}」的${label.value}？`;
  const message = question
    ? (question.question || question.stem || '').slice(0, 80)
    : `将从本课的${label.value}列表中移除全部 ${questions.value.length} 道题，练习记录会保留。`;

  try {
    await showConfirmDialog({
      title, message,
      confirmButtonText: action,
      cancelButtonText: '返回',
      confirmButtonColor: '#b33d24'
    });
  } catch {
    return;
  }

  removing.value = true;
  try {
    const target = question ? `/${question.id}` : `?subjectId=${encodeURIComponent(subject.id)}`;
    await api.delete(`/practice/${collection}${target}`);
    revision++;
    rows.value = rows.value.filter(row => question ? row.id !== question.id : !belongsTo(row, subject));
    window.dispatchEvent(new Event('qanda:stats-updated'));
    showToast({ type: 'success', message: `已${action}` });
  } catch (cause) {
    showToast({ type: 'fail', message: cause instanceof Error ? cause.message : '操作失败，请重试' });
  } finally {
    removing.value = false;
  }
}
</script>

<template>
  <section class="study-page">
    <SubjectDirectory :page="mode" :subjects="subjectLinks" :selected-id="selectedId">
      <template #meta>
        <template v-if="subjectStats">
          <span>共 {{ subjectStats.totalQuestionCount }} 题</span>
          <span v-if="!gradedTotal(subjectStats) && subjectStats.totalQuestionCount">自主复习，不计分</span>
          <span v-else-if="gradedTotal(subjectStats) < subjectStats.totalQuestionCount">已做 {{ subjectStats.answerCount }} / {{ gradedTotal(subjectStats) }} 道可判分题</span>
          <span v-else>已做 {{ subjectStats.answerCount }} 题</span>
          <span v-if="subjectStats.answerCount">正确率 {{ subjectStats.accuracy }}%</span>
        </template>
      </template>
      <template v-if="practiceLink" #actions>
        <RouterLink :to="practiceLink" class="study-button study-button--primary">
          <ListRestart :size="17" aria-hidden="true" />练习{{ keyword ? '全部' : '' }}{{ label }}
        </RouterLink>
        <button type="button" class="study-button review-clear" :disabled="removing || Boolean(keyword)" @click="remove()">
          <Trash2 :size="16" aria-hidden="true" />清空{{ label }}
        </button>
      </template>

      <div v-if="loading || loadingReview" class="catalog-notice" role="status">
        <van-loading size="22" type="spinner">正在加载复盘记录…</van-loading>
      </div>
      <div v-else-if="error || reviewError" class="catalog-notice" role="alert">
        <p>{{ error || reviewError }}</p>
        <button class="study-button" type="button" @click="loadSubjects()">重新加载</button>
      </div>
      <div v-else-if="!subjects.length" class="catalog-notice" role="status">
        <h3>还没有可复习的科目</h3>
      </div>
      <template v-else>
        <CatalogToolbar v-model="search" label="搜索题目或单元" :hide-search="!questions.length" :result-count="results.length">
          <RouterLink
            :to="{ name: 'wrongs', query: { ...route.query, subjectId: selectedId || undefined } }"
            :aria-current="favoriteMode ? 'false' : 'true'"
          >
            错题本 <small>{{ subjectWrongs.length }}</small>
          </RouterLink>
          <RouterLink
            :to="{ name: 'favorites', query: { ...route.query, subjectId: selectedId || undefined } }"
            :aria-current="favoriteMode ? 'true' : 'false'"
          >
            收藏夹 <small>{{ subjectFavorites.length }}</small>
          </RouterLink>
        </CatalogToolbar>

        <div v-if="!questions.length" class="catalog-notice review-empty" role="status">
          <div class="review-symbol" aria-hidden="true">
            <Star v-if="favoriteMode" :size="38" :stroke-width="1.6" />
            <CircleCheck v-else :size="38" :stroke-width="1.6" />
          </div>
          <h3>{{ favoriteMode ? '还没有收藏题目' : '暂无待复习的错题' }}</h3>
          <template v-if="firstWithQuestions">
            <p>「{{ firstWithQuestions.name }}」有 {{ firstWithQuestions.count }} 道{{ label }}可供复习。</p>
            <RouterLink :to="{ name: mode, query: { subjectId: firstWithQuestions.id } }">
              前往复习 <ArrowRight :size="16" aria-hidden="true" />
            </RouterLink>
          </template>
          <template v-else>
            <p>{{ favoriteMode ? '练习时点亮星标，就能在这里回顾。' : '开启自动收录后，错题会按科目保存。' }}</p>
            <RouterLink v-if="practiceSubject" :to="{ name: 'library', query: { subjectId: practiceSubject.id } }">
              去题库练习 <ArrowRight :size="16" aria-hidden="true" />
            </RouterLink>
          </template>
        </div>
        <div v-else-if="!results.length" class="catalog-notice" role="status">
          <SearchX :size="33" aria-hidden="true" />
          <h3>没有找到匹配的题目</h3>
          <button class="study-button" type="button" @click="search = ''">清除搜索</button>
        </div>
        <ReviewQuestions
          v-else
          :key="[mode, selectedId, keyword].join('/')"
          :questions="results"
          :mode="mode"
          :disabled="removing"
          @remove="remove"
        />
      </template>
    </SubjectDirectory>
  </section>
</template>

<style scoped>
.review-clear.study-button:hover {
  background: #fff5f2;
  color: #b33d24;
  border-color: #eabdb2;
}

.review-empty {
  padding: 36px 16px;
  overflow-wrap: anywhere;
}

.review-symbol {
  display: grid;
  place-items: center;
  width: 82px;
  height: 82px;
  margin-bottom: 8px;
  border-radius: 50%;
  background: #edf4ff;
  color: var(--accent);
}

.review-empty a {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  margin-top: 4px;
  font-size: 15px;
  font-weight: 550;
  color: var(--accent);
}

.review-empty a:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
