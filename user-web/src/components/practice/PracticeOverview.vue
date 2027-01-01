<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { ArrowRight, Grid2x2, Star, X } from '@lucide/vue';
import { getQuestionDisplayGroups } from '../../utils/practiceProgress';
import { buildPracticeOverviewGroups, buildReadingOverviewPassageGroups, isReadingOverviewItem } from '../../utils/practiceOverview';
import { questionTypeText } from '../../utils/question';
import type { PracticeDrafts, practiceRunStats, ReviewedShortAnswers } from '../../utils/practiceRun';
import type { PracticeSessionRecord } from '../../types/practice';

type Question = { id: string; type: string; favorite?: boolean; bankName?: string; unitName?: string };
const props = defineProps<{
  compact: boolean;
  questions: Question[];
  current: number;
  records: Record<string, PracticeSessionRecord>;
  shortAnswers: ReviewedShortAnswers;
  drafts: PracticeDrafts;
  stats: ReturnType<typeof practiceRunStats>;
  subject: boolean;
  random: boolean;
}>();
const emit = defineEmits<{ close: []; jump: [index: number] }>();
const panel = ref<HTMLElement>();
const list = ref<HTMLElement>();
const stateLabels = { correct: '答对', wrong: '答错', reviewed: '已查看', draft: '待确认', unanswered: '未完成', document: '文档' };

function status(index: number) {
  const question = props.questions[index];
  if (question.type === 'python') return 'document';
  if (question.type === 'short' && Object.hasOwn(props.shortAnswers, question.id)) return 'reviewed';
  const record = props.records[question.id];
  if (record) return record.correct ? 'correct' : 'wrong';
  return props.drafts[question.id] ? 'draft' : 'unanswered';
}
const groups = computed(() => {
  const items = getQuestionDisplayGroups(props.questions).map(group => ({
    index: group.firstIndex, number: group.number, indices: group.indices, question: group.question,
    subItems: group.indices.map((index, i) => ({ index, number: i + 1, question: props.questions[index] }))
  }));
  return buildPracticeOverviewGroups(items, {
    isSubjectPractice: props.subject, isRandomOrder: props.random, questionTypeLabel: questionTypeText
  }).map(group => ({
    ...group,
    sections: group.typeGroups.flatMap(type => {
      // In shuffled queues, expand reading subquestions even when interleaved with other types.
      if (type.items.every(isReadingOverviewItem)) {
        return buildReadingOverviewPassageGroups(type.items).map(passage => ({
          title: passage.title, items: passage.items
        }));
      }
      return [{
        title: !type.hideLabel && (group.typeGroups.length > 1 || props.subject) ? type.label : '',
        items: type.items.flatMap(item => isReadingOverviewItem(item) && item.subItems?.length
          ? item.subItems.map(sub => ({ ...sub, number: item.number, subNumber: sub.number }))
          : [item])
      }];
    })
  }));
});
function itemNumber(item: { number: number; subNumber?: number }) {
  return item.subNumber ? item.number + '.' + item.subNumber : item.number;
}
function label(item: { index: number; number: number }) {
  const question = props.questions[item.index];
  return [props.subject && (question.unitName || question.bankName), questionTypeText(question),
    '第 ' + itemNumber(item) + (question.type === 'reading' ? ' 小题' : ' 题'),
    stateLabels[status(item.index)], question.favorite && '已收藏'].filter(Boolean).join('，');
}
async function revealCurrent() {
  await nextTick();
  const container = list.value;
  const current = container?.querySelector<HTMLElement>('[aria-current]');
  if (!container || !current) return;
  const rect = container.getBoundingClientRect();
  const button = current.getBoundingClientRect();
  if (button.bottom > rect.bottom - 4 || button.top < rect.top + 4) {
    container.scrollTop += button.top - rect.top - (rect.height - button.height) / 2;
  }
}
onMounted(() => {
  if (panel.value instanceof HTMLDialogElement) panel.value.showModal();
  void revealCurrent();
});
watch(() => props.current, revealCurrent);
</script>

<template>
  <component :is="compact ? 'dialog' : 'aside'" ref="panel" class="run-sheet" aria-label="答题卡"
    @cancel.prevent="emit('close')" @click.self="compact && emit('close')">
    <div class="run-sheet-body">
      <header>
        <Grid2x2 :size="18" /><h2>答题卡</h2>
        <button v-if="compact" aria-label="关闭答题卡" @click="emit('close')"><X :size="20" /></button>
        <span v-else-if="stats.accuracy !== null">正确率 <b>{{ stats.accuracy }}%</b></span>
      </header>
      <template v-if="stats.total">
        <div class="sheet-count">{{ stats.shortCount ? '已完成' : '已答' }} <strong>{{ stats.answered }}</strong> / {{ stats.total }}
          <span v-if="questions.some(q => q.type === 'reading')">按小题计</span>
        </div>
        <progress aria-label="答题进度" :value="stats.answered" :max="stats.total" />
        <div class="sheet-legend">
          <template v-if="stats.total > stats.shortCount">
            <span class="correct">答对 {{ stats.correct }}</span>
            <span class="wrong">答错 {{ stats.wrong }}</span>
          </template>
          <span v-if="stats.shortCount" class="reviewed">已查看 {{ stats.reviewed }}</span>
          <span>{{ stats.shortCount ? '未完成' : '未答' }} {{ stats.unanswered.length - Object.keys(drafts).length }}</span>
          <span v-if="Object.keys(drafts).length" class="draft">待确认 {{ Object.keys(drafts).length }}</span>
        </div>
      </template>
      <div ref="list" class="sheet-list">
        <section v-for="group in groups" :key="group.type">
          <h3>{{ group.label }}</h3>
          <div v-for="(section, index) in group.sections" :key="index">
            <h4 v-if="section.title" :title="section.title">{{ section.title }}</h4>
            <div class="sheet-numbers">
              <button v-for="item in section.items" :key="item.index" class="qx-overview-index-btn"
                :class="status(item.index)" :aria-current="current === item.index ? 'step' : undefined"
                :aria-label="label(item)" :title="label(item)" @click="emit('jump', item.index)">
                {{ itemNumber(item) }}
                <Star v-if="questions[item.index].favorite" :size="11" fill="#f8af21" />
              </button>
            </div>
          </div>
        </section>
      </div>
      <button v-if="stats.unanswered.length && stats.unanswered[0] !== current" class="sheet-jump" @click="emit('jump', stats.unanswered[0])">
        {{ stats.shortCount ? '去第一道未完成题' : '去第一道未答题' }} <ArrowRight :size="15" />
      </button>
    </div>
  </component>
</template>

<style scoped>
.run-sheet {
  background: #f6f8fc;
  color: var(--ink);
  border: 1px solid #e8edf6;
  border-radius: 18px;
  align-self: start;
  max-height: 100%;
  width: 100%;
  min-height: 0;
  padding: 0;
}
.run-sheet-body {
  display: flex;
  flex-direction: column;
  padding: 23px;
  max-height: calc(var(--practice-vvh, 100dvh) - 148px);
}
header, header button, .sheet-legend, .sheet-jump, .sheet-count { display: flex; align-items: center; }
header { gap: 9px; }
header > svg { color: var(--accent); }
header button, header span, .sheet-count span { margin-left: auto; }
header button { padding: 8px; margin-right: -6px; color: var(--ink); }
header span, .sheet-count span { color: var(--muted); font-size: 13px; }
header b { color: var(--ink); font-weight: 600; }
h2 { margin: 0; font-size: 18px; font-weight: 600; }
.sheet-count { gap: 5px; margin-top: 20px; font-size: 14px; color: var(--muted); }
.sheet-count strong { color: var(--ink); font-size: 16px; }
progress { margin-top: 9px; flex-shrink: 0; }
.sheet-legend { gap: 9px 14px; flex-wrap: wrap; color: #53637d; font-size: 13px; margin-top: 15px; }
.sheet-legend span::before { content: ''; display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; background: var(--dot, #aebbd0); vertical-align: 2px; }
.correct { --dot: #15956a; --fg: #087653; --bg: #dcf5ea; }
.wrong { --dot: #e45850; --fg: #bc362f; --bg: #fee5e4; }
.reviewed { --dot: #5682e7; --fg: #204ebd; --bg: #e0eaff; }
.draft { --dot: #d69013; --fg: #90520c; --bg: #ffefc9; }
.sheet-list { margin: 20px -6px 0; padding: 0 6px 4px; border-top: 1px solid #e2e7f1; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
h3 { margin: 18px 0 12px; font-size: 14px; font-weight: 500; }
h4 { color: #52627c; font-size: 13px; margin: 14px 0 10px; font-weight: 500; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sheet-numbers { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px 9px; }
.qx-overview-index-btn {
  position: relative;
  min-height: 39px;
  padding: 0;
  color: var(--fg, #46546d);
  background: var(--bg, white);
  border: 1px solid var(--bg, #dfe5ef);
  border-radius: 9px;
  font-size: 14px;
  font-weight: 500;
}
.qx-overview-index-btn:hover { border-color: var(--accent); }
.qx-overview-index-btn[aria-current] { box-shadow: 0 0 0 2px var(--accent); border-color: white; }
.qx-overview-index-btn:is(.unanswered,.document)[aria-current] { background: var(--accent); color: white; border-color: var(--accent); box-shadow: none; }
.qx-overview-index-btn svg { position: absolute; top: -3px; right: -3px; color: #d88203; }
.sheet-jump { justify-content: center; gap: 6px; margin: 16px 0 -9px; font-size: 14px; color: var(--accent); padding: 8px; }
.sheet-jump:hover { text-decoration: underline; }
dialog.run-sheet { position: fixed; margin: auto auto 0; border-radius: 22px 22px 0 0; border: none; max-width: 560px; }
dialog.run-sheet::backdrop { background: #15244457; }
dialog .run-sheet-body { max-height: 82dvh; padding: 15px 22px calc(24px + env(safe-area-inset-bottom)); }
dialog .sheet-count { margin-top: 8px; }
dialog .sheet-numbers { grid-template-columns: repeat(auto-fill, minmax(42px, 1fr)); }
@media (max-height: 550px) {
  .run-sheet-body, dialog .run-sheet-body { max-height: min(95dvh, var(--practice-vvh, 100dvh)); overflow-y: auto; }
  .sheet-list { min-height: 110px; }
  aside .run-sheet-body { max-height: calc(100dvh - 116px); }
}
</style>
