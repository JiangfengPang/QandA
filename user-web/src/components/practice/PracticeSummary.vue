<script setup lang="ts">
import type { ChapterSound } from '../../utils/chapterSound';
import { computed, onMounted, useTemplateRef } from 'vue';
import { ArrowLeft, CloudCheck, RotateCcw, Trophy } from '@lucide/vue';
import { formatDuration } from '../../utils/duration';
import type { PracticeSessionRecord } from '../../types/practice';
import type { practiceRunStats, ReviewQuestion, ReviewedShortAnswers } from '../../utils/practiceRun';
import ChapterFireworks from './ChapterFireworks.vue';
import PracticeReview from './PracticeReview.vue';

const props = defineProps<{
  title: string;
  fontClass: string;
  stats: ReturnType<typeof practiceRunStats>;
  questions: ReviewQuestion[];
  records: Record<string, PracticeSessionRecord>;
  shortAnswers: ReviewedShortAnswers;
  pending: boolean;
  perfect: boolean;
  sound?: ChapterSound;
}>();
const emit = defineEmits<{ back: []; retry: []; resume: [index: number] }>();
const hasGraded = computed(() => props.stats.total > props.stats.shortCount);
const results = computed(() => [
  ...(hasGraded.value ? [
    { label: '答对', count: props.stats.correct, color: '#169870' },
    { label: '答错', count: props.stats.wrong, color: '#e26464' }
  ] : []),
  ...(props.stats.shortCount ? [{ label: '已查看', count: props.stats.reviewed, color: '#5682e7' }] : []),
  { label: props.stats.shortCount ? '未完成' : '未答', count: props.stats.unanswered.length, color: '#b9c4d6' }
]);
const heading = useTemplateRef<HTMLHeadingElement>('heading');
onMounted(() => heading.value?.focus({ preventScroll: true }));
</script>

<template>
  <section class="practice-summary" aria-labelledby="summary-title">
    <ChapterFireworks v-if="perfect" :count="stats.correct" :sound="sound" />
    <header class="summary-top">
      <div class="summary-toolbar">
        <button class="run-back" type="button" aria-label="返回" title="返回" @click="emit('back')">
          <ArrowLeft :size="21" aria-hidden="true" />
        </button>
        <h1 id="summary-title" ref="heading" tabindex="-1">
          <template v-if="perfect"><Trophy :size="21" color="#ae6400" fill="#ffda74" aria-hidden="true" /> 全章答对</template>
          <template v-else>练习总结</template>
        </h1>
        <p class="subject" :title="title">{{ title }}</p>
        <span v-if="pending" class="pending" role="status" title="统计数据可能稍后更新">
          <CloudCheck :size="16" aria-hidden="true" /> 已提交
        </span>
        <button v-if="stats.wrong" type="button" class="study-button study-button--primary" @click="emit('retry')">
          <RotateCcw :size="16" aria-hidden="true" />重练本轮错题
        </button>
      </div>
    </header>

    <div class="summary-results">
      <dl class="metrics">
        <div v-if="hasGraded">
          <dt>正确率</dt>
          <dd class="accuracy">{{ stats.accuracy ?? '—' }}<small v-if="stats.accuracy !== null">%</small></dd>
        </div>
        <div>
          <dt>{{ stats.shortCount ? '已完成' : questions.some(q => q.type === 'reading') ? '已答小题' : '已答题数' }}</dt>
          <dd>{{ stats.answered }}<small class="total"> / {{ stats.total }}</small></dd>
        </div>
        <div v-if="hasGraded">
          <dt>{{ stats.shortCount ? '计分题用时' : '答题用时' }}</dt>
          <dd class="duration">{{ formatDuration(stats.seconds) }}</dd>
        </div>
      </dl>
      <div class="distribution">
        <dl>
          <div v-for="result in results" :key="result.label" :style="{ '--dot': result.color }">
            <dt>{{ result.label }}</dt>
            <dd>{{ result.count }}</dd>
          </div>
        </dl>
        <div class="outcomes" aria-hidden="true">
          <template v-for="result in results" :key="result.label">
            <span v-if="result.count" :style="{ flex: result.count, backgroundColor: result.color }"></span>
          </template>
        </div>
      </div>
    </div>

    <PracticeReview :questions="questions" :records="records" :short-answers="shortAnswers" :stats="stats" :font-class="fontClass"
      @resume="emit('resume', $event)">
      <template #feedback="item"><slot name="feedback" v-bind="item" /></template>
    </PracticeReview>
  </section>
</template>

<style scoped>
.practice-summary {
  --summary-width: min(1140px, 100% - clamp(48px, 10vw, 144px));
  height: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto minmax(0, 1fr);
  overflow: auto;
  font-variant-numeric: tabular-nums;
}
h1, p, dl, dd { margin: 0; }
.summary-top { border-bottom: 1px solid var(--line); padding-top: env(safe-area-inset-top); }
.summary-toolbar, .summary-results { width: var(--summary-width); margin-inline: auto; align-items: center; }
.summary-toolbar { display: flex; gap: 18px; min-height: 72px; }
h1[tabindex="-1"]:focus { outline: none; }
h1 { display: flex; align-items: center; gap: 7px; outline: none; font-size: 20px; font-weight: 600; white-space: nowrap; }
.subject {
  min-width: 0;
  flex: 1;
  padding-left: 18px;
  border-left: 1px solid #dce2ed;
  font-size: 15px;
  color: #53647e;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pending { display: inline-flex; color: var(--muted); font-size: 13px; gap: 6px; align-items: center; }
.summary-toolbar .study-button { min-height: 38px; font-weight: 500; }
.summary-results {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
  padding: 26px 0;
  border-bottom: 1px solid var(--line);
}
.metrics, .distribution dl { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.distribution dl { flex-wrap: wrap; gap: 4px 10px; }
.metrics { padding-right: clamp(30px, 5vw, 76px); border-right: 1px solid var(--line); }
dt { font-size: 14px; color: #586880; }
.metrics dd {
  display: flex;
  align-items: baseline;
  margin-top: 5px;
  font: 570 30px/40px 'DM Sans Variable', var(--qx-font-sans);
  letter-spacing: -.025em;
}
.metrics .accuracy { font-size: 38px; color: var(--accent); }
.metrics small { margin-left: 3px; font-size: 21px; line-height: 1; }
.metrics .total { color: var(--muted); margin-left: 7px; font-size: 18px; font-weight: 400; }
.metrics .duration { font-size: 23px; font-weight: 500; }
.distribution { padding-left: clamp(30px, 5vw, 76px); }
.distribution dl div, .distribution dt { display: flex; align-items: center; gap: 8px; }
.distribution dt::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--dot); }
.distribution dd { font: 560 20px/1.5 'DM Sans Variable', var(--qx-font-sans); }
.outcomes { display: flex; gap: 3px; height: 9px; margin-top: 12px; border-radius: 6px; overflow: hidden; }
.outcomes span { min-width: 2px; }
@media (min-width: 801px) and (max-height: 740px) {
  .summary-toolbar { min-height: 60px; }
  .summary-results { padding-block: 16px; }
}
@media (max-width: 800px) {
  .practice-summary { --summary-width: calc(100% - 36px); display: block; }
  .summary-toolbar {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 5px 8px;
    padding: 10px 0 12px;
  }
  .summary-toolbar h1 { font-size: 18px; }
  .summary-toolbar .study-button { grid-area: 1 / 3; padding-inline: 11px; gap: 6px; font-size: 13px; }
  .subject { grid-column: 1 / -1; grid-row: 2; font-size: 13px; border: 0; padding: 0; }
  .subject:has(+ .pending) { grid-column: 1 / 3; }
  .pending { grid-area: 2 / 3; justify-self: end; font-size: 12px; gap: 4px; }
  .summary-results { grid-template-columns: 1fr; gap: 16px; padding: 16px 0; }
  .metrics { padding: 0; border: 0; }
  .metrics dt, .distribution dt { font-size: 13px; }
  .metrics dd { font-size: 23px; line-height: 32px; margin-top: 2px; }
  .metrics .accuracy { font-size: 28px; }
  .metrics small, .metrics .duration { font-size: 17px; }
  .metrics .total { font-size: 15px; margin-left: 4px; }
  .distribution { padding: 0; }
  .distribution dl div, .distribution dt { gap: 5px; }
  .distribution dd { font-size: 16px; }
  .outcomes { margin-top: 6px; height: 6px; }
}
@media (max-width: 380px) {
  .metrics .duration { font-size: 15px; }
  .metrics .accuracy, .metrics dd { font-size: 21px; }
  .summary-toolbar .study-button { padding-inline: 8px; }
}
@media (max-height: 490px) {
  .practice-summary { display: block; }
}
</style>
