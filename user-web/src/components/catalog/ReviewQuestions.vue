<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, useTemplateRef, watch } from 'vue';
import { ChevronDown, ChevronRight } from '@lucide/vue';
import TutorButton from '../practice/TutorButton.vue';
import SpeakButton from '../SpeakButton.vue';
import { speechItemsForQuestion } from '../../utils/pronunciation';
import { documentMarkdown, judgeAnswerKey, judgeOptionDisplay, optionKeyDisplay, questionTypeText, type QuestionOption } from '../../utils/question';
import { initialReviewRenderCount, nextReviewRenderCount, REVIEW_SCROLL_LOAD_THRESHOLD_PX } from '../../utils/reviewList';

export type ReviewQuestion = {
  id: string;
  subjectId?: string;
  subjectName?: string;
  bankId: string;
  unitName?: string;
  bankName?: string;
  type: string;
  typeLabel?: string | null;
  question?: string;
  stem?: string;
  answer: (string | string[])[];
  options?: QuestionOption[];
  explanation?: string;
};

const QuestionMarkdown = defineAsyncComponent(() => import('../PythonMarkdown.vue'));
const props = defineProps<{
  questions: ReviewQuestion[];
  mode: 'wrongs' | 'favorites';
  disabled: boolean;
}>();
const emit = defineEmits<{ remove: [question: ReviewQuestion] }>();
const limit = shallowRef(initialReviewRenderCount(props.questions.length));
const more = useTemplateRef<HTMLButtonElement>('more');
const visible = computed(() => props.questions.slice(0, limit.value));
const openDocuments = shallowRef(new Set<string>());

// Avoid rendering large documents and downloading their images while collapsed.
function toggleDocument(event: Event, id: string) {
  const ids = new Set(openDocuments.value);
  if ((event.currentTarget as HTMLDetailsElement).open) ids.add(id);
  else ids.delete(id);
  openDocuments.value = ids;
}

function loadMore() {
  limit.value = nextReviewRenderCount(props.questions.length, limit.value);
}

watch(more, (target, _previous, onCleanup) => {
  if (!target || typeof IntersectionObserver === 'undefined') return;
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) loadMore();
  }, { rootMargin: `${REVIEW_SCROLL_LOAD_THRESHOLD_PX}px 0px` });
  observer.observe(target);
  onCleanup(() => observer.disconnect());
});

function answerText(question: ReviewQuestion) {
  return question.answer.map(answer => {
    if (Array.isArray(answer)) return answer.join(' / ');
    const key = question.type === 'judge' ? judgeAnswerKey(answer) : answer;
    const option = question.options?.find(row => optionKeyDisplay(row, question.type) === key || row.key === key);
    if (option) return `${key}. ${option.text}`;
    if (question.type === 'judge') return `${key}. ${judgeOptionDisplay(key)}`;
    return answer;
  }).join('，');
}
</script>

<template>
  <ol class="review-list">
    <li v-for="item in visible" :key="item.id" class="review-entry">
      <div class="review-source">
        <span>{{ questionTypeText(item) }}</span>
        <span>{{ item.unitName || item.bankName }}</span>
        <TutorButton :question="item" inline answered />
      </div>
      <QuestionMarkdown
        v-if="item.type === 'python'"
        preview-images
        class="review-stem review-markdown"
        :markdown="item.question || item.stem || ''"
      />
      <h3 v-else class="review-stem">{{ item.question || item.stem }}</h3>
      <div class="review-tools">
        <details class="review-answer" @toggle="(item.type === 'python' || item.type === 'short') && toggleDocument($event, item.id)">
          <summary>
            <span class="review-show">{{ item.type === 'python' ? '查看文档' : '查看答案' }}</span>
            <span class="review-hide">{{ item.type === 'python' ? '收起文档' : '收起答案' }}</span>
            <ChevronDown aria-hidden="true" :size="15" />
          </summary>
          <div v-if="item.type === 'python'" class="review-solution">
            <QuestionMarkdown
              v-if="openDocuments.has(item.id)"
              preview-images
              class="review-markdown"
              :markdown="documentMarkdown(item) || '暂无文档内容。'"
            />
            <p v-if="item.explanation">{{ item.explanation }}</p>
          </div>
          <div v-else-if="item.type === 'short'" class="review-solution">
            <strong>参考答案</strong>
            <div class="short-reference">{{ item.answer[0] }}</div>
            <template v-if="item.explanation && openDocuments.has(item.id)">
              <strong>题目解析</strong>
              <QuestionMarkdown preview-images class="review-markdown" :markdown="item.explanation" />
            </template>
          </div>
          <div v-else class="review-solution">
            <strong>正确答案</strong>
            {{ answerText(item) }}
            <SpeakButton
              v-for="speech in speechItemsForQuestion(item)"
              :key="speech.key"
              :text="speech.text"
              :lang="speech.lang"
              :label="speech.label"
              :explicit="speech.explicit"
            />
            <p v-if="item.explanation">{{ item.explanation }}</p>
          </div>
        </details>
        <div class="review-actions">
          <button type="button" :disabled="disabled" @click="emit('remove', item)">
            {{ mode === 'wrongs' ? '移出错题' : '取消收藏' }}
          </button>
          <RouterLink
            :to="{ name: 'practice', params: { bankId: item.bankId }, query: { questionId: item.id, from: mode } }"
          >
            {{ item.type === 'python' ? '阅读文档' : '练习此题' }}<ChevronRight :size="15" aria-hidden="true" />
          </RouterLink>
        </div>
      </div>
    </li>
  </ol>
  <button
    v-if="visible.length < questions.length"
    ref="more"
    type="button"
    class="study-button review-more"
    @click="loadMore"
  >
    加载更多
  </button>
</template>

<style scoped>
.review-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.review-entry {
  padding: 24px 0 14px;
  border-bottom: 1px solid var(--line);
  overflow-wrap: anywhere;
  content-visibility: auto;
  contain-intrinsic-size: auto 162px;
}

.review-source {
  display: flex;
  gap: 12px;
  color: var(--muted);
  font-size: 13px;
  align-items: baseline;
}

.review-source :deep(.tutor-trigger) { margin-left: auto; }
.review-source span:first-child {
  flex-shrink: 0;
  color: #4262a8;
  font-weight: 550;
}

.review-stem {
  margin: 10px 0;
  font-size: 17px;
  line-height: 1.75;
  font-weight: 550;
  white-space: pre-wrap;
}

.review-tools {
  position: relative;
  font-size: 14px;
}

.review-answer summary,
.review-actions a,
.review-actions button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 42px;
  color: var(--muted);
  cursor: pointer;
  padding: 0;
}

.review-answer summary {
  width: fit-content;
  list-style: none;
}

.review-answer summary::-webkit-details-marker,
.review-answer .review-hide,
.review-answer[open] .review-show {
  display: none;
}

.review-answer[open] .review-hide {
  display: inline;
}

.review-answer[open] summary svg {
  transform: rotate(180deg);
}

.review-answer summary:hover,
.review-actions a {
  color: var(--accent);
}

.review-actions {
  position: absolute;
  right: 0;
  top: 0;
  display: flex;
  gap: 20px;
}

.review-actions button:hover {
  color: #b33d24;
}

.review-actions a:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.review-solution {
  margin: 5px 0 12px;
  padding: 4px 0 4px 16px;
  border-left: 3px solid #cbdcfa;
  line-height: 1.8;
  font-size: 15px;
  color: var(--ink);
}

.review-solution strong {
  font-size: 14px;
  color: #0a7457;
  margin-right: 10px;
}

.review-solution p {
  white-space: pre-wrap;
  margin: 8px 0 0;
  color: var(--muted);
}
.short-reference { white-space: pre-wrap; margin-bottom: 8px; }

.review-solution :deep(.qx-speak-button) {
  width: 36px;
  height: 36px;
}

.review-markdown {
  white-space: normal;
  overflow-wrap: anywhere;
}

.review-markdown :deep(:is(p, ul, ol, blockquote, table, .qx-code-card, .qx-math-block)) {
  margin: .75em 0;
}

.review-markdown :deep(> :first-child) { margin-top: 0; }
.review-markdown :deep(> :last-child) { margin-bottom: 0; }
.review-markdown :deep(a) { color: var(--accent); text-decoration: underline; }
.review-markdown :deep(.qx-code-card) { border-radius: 8px; overflow: hidden; color: #e2e8f0; background: #0d1117; }
.review-markdown :deep(.qx-code-toolbar) { display: flex; justify-content: space-between; padding: 8px 12px; font-size: 13px; }
.review-markdown :deep(.qx-code-copy-btn) { color: inherit; }
.review-markdown :deep(.qx-code-pre) { margin: 0; }
.review-markdown :deep(.qx-code-line) { display: block; }
.review-markdown :deep(:is(table, .qx-math-block)) { display: block; overflow-x: auto; border-collapse: collapse; }
.review-markdown :deep(:is(th, td)) { padding: 6px 10px; border: 1px solid var(--line); }

.review-more.study-button {
  display: flex;
  margin: 20px auto 0;
}

@media (max-width: 600px) {
  .review-stem {
    font-size: 16px;
  }

  .review-actions {
    gap: 14px;
  }
}

@media (max-width: 350px) {
  .review-tools {
    font-size: 13px;
  }
}
</style>
