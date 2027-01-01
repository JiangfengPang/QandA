<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, useTemplateRef, watch } from 'vue';
import { ArrowRight, BookOpen, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CircleX } from '@lucide/vue';
import { practiceReviewItems, type practiceRunStats, type ReviewQuestion, type ReviewedShortAnswers } from '../../utils/practiceRun';
import type { PracticeSessionRecord } from '../../types/practice';
import { normalizeOptions, questionTypeBadge } from '../../utils/question';
import { formatDuration } from '../../utils/duration';
import TutorButton from './TutorButton.vue';
import AnswerOptions from './AnswerOptions.vue';
import ShortAnswer from './ShortAnswer.vue';

const PythonMarkdown = defineAsyncComponent(() => import('../PythonMarkdown.vue'));
const props = defineProps<{
  questions: ReviewQuestion[];
  fontClass: string;
  records: Record<string, PracticeSessionRecord>;
  shortAnswers: ReviewedShortAnswers;
  stats: ReturnType<typeof practiceRunStats>;
}>();
const emit = defineEmits<{ resume: [index: number] }>();
const states = {
  correct: { label: '答对', icon: CircleCheck },
  wrong: { label: '答错', icon: CircleX },
  reviewed: { label: '已查看', icon: BookOpen },
  unanswered: { label: '未完成', icon: CircleDashed }
};
const filters = computed(() => ([
  { key: 'all', label: '全部', count: props.stats.total },
  { key: 'wrong', label: '错题', count: props.stats.wrong },
  { key: 'unanswered', label: props.stats.shortCount ? '未完成' : '未答', count: props.stats.unanswered.length }
] as const).filter(tab => tab.key !== 'wrong' || props.stats.total > props.stats.shortCount));
type Filter = typeof filters.value[number]['key'];
const filter = ref<Filter>(props.stats.wrong ? 'wrong' : props.stats.unanswered.length ? 'unanswered' : 'all');
const position = ref(0);
const items = computed(() => practiceReviewItems(props.questions, props.records, props.shortAnswers));
const visible = computed(() => filter.value === 'all' ? items.value : items.value.filter(item => item.status === filter.value));
const active = computed(() => visible.value[position.value]);
const list = useTemplateRef<HTMLElement>('list');
const detail = useTemplateRef<HTMLElement>('detail');

function switchFilter(key: Filter) {
  if (key === filter.value) return;
  filter.value = key;
  position.value = 0;
}

function navigateList(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const last = visible.value.length - 1;
  switch (event.key) {
    case 'ArrowUp': case 'ArrowLeft': position.value = Math.max(0, position.value - 1); break;
    case 'ArrowDown': case 'ArrowRight': position.value = Math.min(last, position.value + 1); break;
    case 'Home': position.value = 0; break;
    case 'End': position.value = last; break;
    default: return;
  }
  event.preventDefault();
  void nextTick(() => list.value?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true }));
}

watch(visible, rows => {
  if (!rows.length) switchFilter('all');
  else if (position.value >= rows.length) position.value = rows.length - 1;
});

watch([filter, position], () => {
  if (detail.value) detail.value.scrollTop = 0;
  const container = list.value;
  const button = container?.querySelector<HTMLElement>('[aria-current]');
  if (!container || !button) return;
  // On phones the list sticks to the top while the whole report scrolls.
  const review = container.closest('.practice-review');
  const report = container.closest('.practice-summary');
  if (review && report) {
    const offset = review.getBoundingClientRect().top - report.getBoundingClientRect().top;
    if (offset < 0) report.scrollTop += offset;
  }
  const item = button.getBoundingClientRect();
  const bounds = container.getBoundingClientRect();
  if (item.top < bounds.top) container.scrollTop += item.top - bounds.top;
  if (item.bottom > bounds.bottom) container.scrollTop += item.bottom - bounds.bottom;
  if (item.left < bounds.left) container.scrollLeft += item.left - bounds.left;
  if (item.right > bounds.right) container.scrollLeft += item.right - bounds.right;
}, { flush: 'post' });
</script>

<template>
  <section v-if="active" class="practice-review" aria-label="答题回顾">
    <aside>
      <div class="review-filters" role="group" aria-label="筛选题目">
        <button v-for="tab in filters" :key="tab.key" type="button"
          :aria-pressed="filter === tab.key" :disabled="!tab.count" @click="switchFilter(tab.key)">
          {{ tab.label }} <span>{{ tab.count }}</span>
        </button>
      </div>
      <nav ref="list" class="review-list" aria-label="本轮题目" @keydown="navigateList">
        <button v-for="(item, index) in visible" :key="item.question.id" type="button"
          :tabindex="index === position ? 0 : -1"
          :class="item.status" :aria-current="index === position ? 'true' : undefined"
          :aria-label="'第 ' + item.number + ' 题，' + states[item.status].label + '，' + item.stem"
          @click="position = index">
          <component :is="states[item.status].icon" :size="16" aria-hidden="true" />
          <span class="number">{{ item.number }}</span>
          <span class="excerpt">{{ item.stem }}</span>
          <ChevronRight v-if="index === position" class="pointer" :size="15" aria-hidden="true" />
        </button>
      </nav>
    </aside>

    <div class="review-pane">
      <div class="review-nav">
        <div class="review-meta" aria-live="polite" aria-atomic="true">
          <strong>第 {{ active.number }} 题</strong>
          <span class="run-type">{{ questionTypeBadge(active.question) }}</span>
          <span v-if="active.record?.durationSeconds != null" class="time">
            {{ formatDuration(active.record.durationSeconds) }}
          </span>
        </div>
        <div class="pager">
          <button type="button" aria-label="上一题" title="上一题" :disabled="!position" @click="position--">
            <ChevronLeft :size="19" />
          </button>
          <span>{{ position + 1 }} / {{ visible.length }}</span>
          <button type="button" aria-label="下一题" title="下一题" :disabled="position + 1 >= visible.length"
            @click="position++"><ChevronRight :size="19" /></button>
        </div>
      </div>

      <div ref="detail" class="review-content">
        <article :key="active.question.id" class="run-question" :class="fontClass">
          <details v-if="active.question.type === 'reading' && active.question.readingPassage">
            <summary>阅读原文 <ChevronDown :size="15" /></summary>
            <PythonMarkdown class="run-passage" :markdown="active.question.readingPassage" preview-images />
          </details>
          <h2 class="run-stem">{{ active.stem }}</h2>
          <TutorButton :question="active.question" :correct="active.record?.correct" :answered="active.status !== 'unanswered'"
            :selected="active.record?.userAnswer.join('、') || shortAnswers[active.question.id]" />
          <AnswerOptions v-if="active.question.type !== 'fill' && active.question.type !== 'short'" :options="normalizeOptions(active.question.options || [])"
            :class="{ 'option-preview': !active.record }" :type="active.question.type"
            :selected="active.record?.userAnswer ?? []" :answer="active.record?.answer ?? []" submitted />
          <ShortAnswer v-if="active.status === 'reviewed'" :response="shortAnswers[active.question.id]"
            :reference="active.question.answer?.[0] ?? ''" :explanation="active.question.explanation" />
          <slot v-else-if="active.record" name="feedback" :question="active.question" :record="active.record" />
          <button v-else class="study-button study-button--primary resume-answer" type="button" @click="emit('resume', active.index)">
            继续作答 <ArrowRight :size="16" aria-hidden="true" />
          </button>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.practice-review {
  width: var(--summary-width);
  margin: 24px auto 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(308px, 33%) minmax(0, 1fr);
  gap: clamp(24px, 3vw, 44px);
}
aside, .review-pane { min-width: 0; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); }
aside { padding-right: clamp(16px, 2vw, 28px); border-right: 1px solid var(--line); }
.review-filters, .review-nav, .pager, .review-meta, .pager button { display: flex; align-items: center; }
.review-filters { gap: clamp(16px, 2vw, 26px); border-bottom: 1px solid var(--line); }
.review-filters button {
  font-size: 15px;
  color: #596981;
  padding: 0 1px;
  min-height: 44px;
  border-bottom: 2px solid transparent;
  white-space: nowrap;
}
.review-filters button span { font-size: 13px; margin-left: 2px; }
.review-filters button:enabled:hover, .review-filters button[aria-pressed=true] { color: var(--accent); }
.review-filters button[aria-pressed=true] { border-color: currentColor; font-weight: 550; }
.review-list, .review-content { overflow-y: auto; scrollbar-width: thin; scrollbar-color: #d7deeb transparent; }
.review-list { padding: 10px 0 24px; }
.review-list button {
  width: 100%;
  min-height: 50px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 11px 10px;
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.6;
  color: #36465f;
  text-align: left;
}
.review-list button:hover { background: var(--wash); }
.review-list button[aria-current] { background: #edf3ff; color: var(--accent-active); }
.review-list button:focus-visible { outline-offset: -3px; }
.review-list button > svg:first-child { color: var(--state); }
.correct { --state: #0d8965; }
.wrong { --state: #d4444c; }
.reviewed { --state: var(--accent); }
.unanswered { --state: #758197; }
.number { min-width: 1.4em; font-size: 14px; font-weight: 500; }
.excerpt {
  flex: 1;
  min-width: 0;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.review-nav { justify-content: space-between; gap: 10px; min-height: 44px; }
.review-meta { gap: 14px; flex-wrap: wrap; }
.review-meta strong { font-weight: 550; }
.time, .pager { color: var(--muted); font-size: 13px; }
.pager { gap: 4px; white-space: nowrap; }
.pager button { width: 36px; height: 36px; justify-content: center; padding: 0; border-radius: 8px; color: var(--ink); }
.pager button:hover:enabled, summary:hover { color: var(--accent); background: var(--wash); }
.pager span { min-width: 56px; text-align: center; }
.review-content { padding: 16px 12px 36px 0; margin-right: -12px; }
.option-preview :deep(.option-marker) { display: none; }
.option-preview + .resume-answer { margin-top: 18px; }
.resume-answer { font-weight: 500; }
details { margin-bottom: 16px; background: var(--wash); border-radius: 10px; }
summary { display: flex; align-items: center; gap: 8px; cursor: pointer; padding: 10px 16px; font-size: 14px; }
summary::-webkit-details-marker { display: none; }
details[open] svg { transform: rotate(180deg); }
@media (max-height: 490px) {
  .practice-review { height: 86dvh; }
}
@media (max-width: 800px) {
  .practice-review { display: block; height: auto; margin-top: 4px; }
  aside, .review-pane { display: block; border: 0; padding: 0; }
  aside { position: sticky; top: 0; z-index: 1; background: white; }
  .review-filters { gap: 24px; border: none; }
  .review-list { display: flex; gap: 6px; padding: 10px 0; overflow-x: auto; scrollbar-width: none; }
  .review-list button { flex: none; width: auto; padding: 0 10px; gap: 5px; min-height: 39px; background: var(--wash); }
  .review-list button[aria-current] { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .number { min-width: 0; }
  .pointer, .excerpt { display: none; }
  .review-nav { padding: 8px 0; border-top: 1px solid var(--line); }
  .review-meta { gap: 8px; }
  .review-meta strong { font-size: 15px; }
  .review-meta .time { display: none; }
  .review-content {
    overflow: visible;
    margin: 0;
    padding: 4px 0 calc(24px + env(safe-area-inset-bottom));
  }
  .pager { gap: 0; margin-right: -6px; }
  .pager span { min-width: 44px; }
}
</style>
