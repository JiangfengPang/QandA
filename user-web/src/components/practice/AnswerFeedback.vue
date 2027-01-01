<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { ChevronDown, CircleCheck, CircleMinus, CircleX } from '@lucide/vue';
import { choiceFeedback } from '../../utils/choiceFeedback';
import type { SpeechItem } from '../../utils/pronunciation';
import SpeakButton from '../SpeakButton.vue';

const PythonMarkdown = defineAsyncComponent(() => import('../PythonMarkdown.vue'));

type AnswerSpeechPart = {
  key: string;
  prefix: string;
  value: string;
  speechItems: SpeechItem[];
};

const props = defineProps<{
  correct: boolean;
  type: string;
  selected: string[];
  answer: string[];
  parts: AnswerSpeechPart[];
  userSummary: string;
  explanation: string;
  showDetail: boolean;
}>();
const emit = defineEmits<{ reveal: []; detailReady: [] }>();

const breakdown = computed(() => props.type === 'multiple' && !props.correct
  ? choiceFeedback(props.type, props.selected, props.answer)
  : null);
const incomplete = computed(() => !!breakdown.value?.missed.length && !breakdown.value.wrong.length);
</script>

<template>
  <section class="qx-result-box" :class="{ correct, incomplete }" aria-label="答题反馈">
    <div class="feedback-summary" role="status">
      <strong class="feedback-title">
        <CircleCheck v-if="correct" :size="20" aria-hidden="true" />
        <CircleMinus v-else-if="incomplete" :size="20" aria-hidden="true" />
        <CircleX v-else :size="20" aria-hidden="true" />
        {{ correct ? '回答正确' : incomplete ? '回答不完整' : '回答错误' }}
      </strong>
      <div class="qx-result-answer-row">
        <span>正确答案</span>
        <span v-for="part in parts" :key="part.key" class="official-answer">
          {{ part.prefix }}{{ part.value }}
          <SpeakButton
            v-for="item in part.speechItems"
            :key="item.key"
            :text="item.text"
            :lang="item.lang"
            :label="item.label"
            :explicit="item.explicit"
          />
        </span>
      </div>
      <div v-if="breakdown" class="feedback-breakdown">
        <span v-if="breakdown.correct.length" class="matched">选对 {{ breakdown.correct.join('、') }}</span>
        <span v-if="breakdown.wrong.length" class="extra">错选 {{ breakdown.wrong.join('、') }}</span>
        <span v-if="breakdown.missed.length" class="missing">漏选 {{ breakdown.missed.join('、') }}</span>
      </div>
      <span v-else-if="!correct" class="feedback-input">
        {{ type === 'fill' ? '你的答案' : '你的选择' }} <b>{{ userSummary }}</b>
      </span>
    </div>
    <div v-if="showDetail && explanation" class="feedback-explanation">
      <strong class="qx-analysis-title">题目解析</strong>
      <PythonMarkdown class="qx-explanation-text" :markdown="explanation" preview-images
        @vue:mounted="emit('detailReady')" />
    </div>
    <button v-else-if="explanation" class="qx-reveal-answer-btn" type="button" @click="emit('reveal')">
      查看解析 <ChevronDown :size="16" aria-hidden="true" />
    </button>
  </section>
</template>

<style scoped>
.qx-result-box {
  --matched: #087754;
  --extra: #b93240;
  --missing: #945706;
  min-width: 0;
  padding: 16px 18px;
  margin: 20px 0 0;
  border: 0;
  border-radius: 12px;
  background: #f6f8fc;
  color: #51617a;
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.qx-result-box.correct { border: 0; background: #f6f8fc; }
.feedback-summary,
.feedback-breakdown,
.qx-result-answer-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 18px;
}
.feedback-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--extra);
  font-weight: 600;
  font-size: 16px;
}
.feedback-breakdown { flex-basis: 100%; gap: 4px 14px; font-weight: 500; }
.correct .feedback-title, .matched { color: var(--matched); }
.extra, .feedback-input b { color: var(--extra); }
.incomplete .feedback-title, .missing { color: var(--missing); }
.qx-result-answer-row { gap: 4px 10px; font-weight: 600; }
.official-answer { color: #18253e; font-weight: 700; }
.feedback-explanation {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e0e6f0;
}
.qx-analysis-title { color: #18253e; font-size: 15px; font-weight: 600; }
.feedback-explanation .qx-explanation-text {
  padding: 0;
  margin: 6px 0 0;
  font-size: var(--practice-option-size, 16px);
  line-height: 1.75;
  color: #36465f;
}
.feedback-explanation .qx-explanation-text :deep(p) { color: inherit; font-size: inherit; }
.feedback-explanation .qx-explanation-text > :deep(:first-child) { margin-top: 0; }
.feedback-explanation .qx-explanation-text > :deep(:last-child) { margin-bottom: 0; }
.qx-reveal-answer-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
  padding: 0;
  margin: 4px 0 -8px;
  color: var(--practice-accent, #295ce5);
  font-weight: 600;
}
.qx-reveal-answer-btn:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
@media (max-width: 980px), (hover: none) and (pointer: coarse) and (max-device-width: 600px) {
  .qx-analysis-title { font-weight: 700; }
}
@media (max-width: 600px) {
  .qx-result-box { margin-top: 16px; padding: 14px; }
  .feedback-summary { gap: 6px 12px; }
  .feedback-title { font-size: 15px; }
}
</style>
