<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { Trash2 } from '@lucide/vue';
import LearningAdvicePanel from '../components/stats/LearningAdvicePanel.vue';
import SubjectMasteryPanel from '../components/stats/SubjectMasteryPanel.vue';
import WeeklyActivity from '../components/stats/WeeklyActivity.vue';
import { usePracticeStats } from '../composables/usePracticeStats';
import { gradedTotal } from '../types/stats';
import '../styles/stats.css';

const {
  stats,
  loading,
  loadError,
  clearing,
  displayAnswerCount,
  gradedQuestionCount,
  completionRate,
  durationParts,
  wrongDistribution,
  subjectMasteryList,
  learningAdvice,
  loadStats,
  clearRecords
} = usePracticeStats();

const practiceSubjectId = computed(() =>
  subjectMasteryList.value.find(subject => gradedTotal(subject) > subject.answerCount)?.id
  ?? subjectMasteryList.value.find(subject => gradedTotal(subject) > 0)?.id
  ?? subjectMasteryList.value.find(subject => subject.totalQuestionCount > 0)?.id
);

let refreshFrameId: number | undefined;

function scheduleRefreshAndRender() {
  if (refreshFrameId !== undefined || clearing.value || loading.value) return;
  refreshFrameId = requestAnimationFrame(() => {
    refreshFrameId = undefined;
    void loadStats({ silent: true });
  });
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') scheduleRefreshAndRender();
}

onMounted(() => {
  window.addEventListener('focus', scheduleRefreshAndRender);
  window.addEventListener('pageshow', scheduleRefreshAndRender);
  window.addEventListener('qanda:stats-updated', scheduleRefreshAndRender);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  void loadStats();
});

onBeforeUnmount(() => {
  window.removeEventListener('focus', scheduleRefreshAndRender);
  window.removeEventListener('pageshow', scheduleRefreshAndRender);
  window.removeEventListener('qanda:stats-updated', scheduleRefreshAndRender);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  if (refreshFrameId !== undefined) cancelAnimationFrame(refreshFrameId);
});
</script>

<template>
  <section class="study-page report">
    <header class="study-heading">
      <h1>学习统计</h1>
      <button class="report-clear" type="button" :disabled="clearing || loading || Boolean(loadError)" @click="clearRecords">
        <Trash2 aria-hidden="true" :size="16" />
        {{ clearing ? '清空中…' : '清空记录' }}
      </button>
    </header>

    <div v-if="loading" class="report-status" role="status">
      <van-loading type="spinner" size="22">加载中…</van-loading>
    </div>
    <div v-else-if="loadError" class="report-status" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="study-button" @click="loadStats()">重新加载</button>
    </div>

    <template v-else>
      <dl class="report-totals">
        <div>
          <dt>{{ gradedQuestionCount && gradedQuestionCount < stats.totalQuestionCount ? '已做 / 可判分题' : '已做题数' }}</dt>
          <dd>
            <strong>{{ displayAnswerCount.toLocaleString() }}</strong>
            <template v-if="gradedQuestionCount"> / {{ gradedQuestionCount.toLocaleString() }}</template>
          </dd>
          <dd v-if="gradedQuestionCount">完成度 {{ completionRate }}%</dd>
          <dd v-else>{{ stats.totalQuestionCount ? '暂无可判分题' : '暂无题目' }}</dd>
        </div>
        <div>
          <dt>正确率</dt>
          <dd><strong>{{ stats.answerCount ? stats.accuracy : '—' }}</strong><span v-if="stats.answerCount">%</span></dd>
          <dd>答对 {{ stats.correctCount }} 题，答错 {{ stats.wrongCount }} 题</dd>
        </div>
        <div>
          <dt>累计学习时长</dt>
          <dd class="report-duration">
            <span v-for="{ value, unit } in durationParts" :key="unit"><strong>{{ value }}</strong> {{ unit }}</span>
          </dd>
          <dd>累计作答 {{ stats.answerRecordCount.toLocaleString() }} 次</dd>
        </div>
        <div>
          <dt>错题</dt>
          <dd><RouterLink to="/wrongs"><strong>{{ stats.wrongQuestionCount.toLocaleString() }}</strong> 题</RouterLink></dd>
          <dd><RouterLink to="/favorites">收藏 {{ stats.favoriteCount.toLocaleString() }} 题</RouterLink></dd>
        </div>
      </dl>

      <div class="report-activity">
        <WeeklyActivity :days="stats.dailyTrend" />
        <LearningAdvicePanel :items="learningAdvice" :distribution="wrongDistribution" :practice-subject-id="practiceSubjectId" />
      </div>
      <SubjectMasteryPanel :subjects="subjectMasteryList" :bank-count="stats.bankCount" />
    </template>
  </section>
</template>
