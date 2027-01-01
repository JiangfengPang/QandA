<script setup lang="ts">
import { defineAsyncComponent, useTemplateRef, watch } from 'vue';
import { BookOpen } from '@lucide/vue';

const QuestionMarkdown = defineAsyncComponent(() => import('../PythonMarkdown.vue'));
const props = defineProps<{
  reference: string;
  explanation?: string | null;
  response?: string;
}>();
const draft = defineModel<string>({ default: '' });
const solution = useTemplateRef<HTMLElement>('solution');

// Only move focus on an explicit reveal, never when restoring a previous question.
watch(() => props.response, (value, previous) => {
  if (value === undefined || previous !== undefined) return;
  solution.value?.focus({ preventScroll: true });
  solution.value?.scrollIntoView({ block: 'nearest' });
}, { flush: 'post' });
</script>

<template>
  <div v-if="response === undefined" class="short-entry">
    <label for="short-answer">你的回答 <span>选填</span></label>
    <textarea id="short-answer" v-model="draft" rows="5" maxlength="5000"
      placeholder="写下思路，或直接查看参考答案" aria-describedby="short-hint" />
    <div class="short-hint">
      <span id="short-hint">简答题仅供对照，不计入正确率。</span>
      <span>{{ draft.length }} / 5000</span>
    </div>
  </div>
  <div v-else class="short-comparison">
    <div v-if="response.trim()" class="short-response">
      <h3>你的回答</h3>
      <p>{{ response }}</p>
    </div>
    <section ref="solution" class="short-reference" tabindex="-1" aria-label="参考答案">
      <h3><BookOpen :size="17" aria-hidden="true" />参考答案</h3>
      <p>{{ reference }}</p>
      <div v-if="explanation" class="short-explanation">
        <h3>题目解析</h3>
        <QuestionMarkdown :markdown="explanation" preview-images />
      </div>
    </section>
  </div>
</template>

<style scoped>
.short-entry, .short-comparison { font-size: var(--practice-option-size, 16px); line-height: 1.75; }
.short-entry label, .short-comparison h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  line-height: 1.6;
  font-weight: 600;
  color: #42536c;
  margin: 0 0 8px;
}
.short-entry label span, .short-hint { font-size: 13px; color: var(--muted); font-weight: 400; }
.short-entry textarea {
  display: block;
  width: 100%;
  min-height: 104px;
  resize: vertical;
  border: 1px solid #cbd5e5;
  border-radius: 10px;
  padding: 12px 15px;
  font-size: max(16px, var(--practice-option-size));
  line-height: 1.75;
  color: var(--ink);
  background: #fff;
}
.short-entry textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px #295ce519; }
.short-entry textarea::placeholder { color: #738198; }
.short-hint { margin-top: 7px; display: flex; flex-wrap: wrap; gap: 3px 12px; justify-content: space-between; }
.short-hint span:last-child { margin-left: auto; white-space: nowrap; }
.short-comparison p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.short-response { margin-bottom: 18px; }
.short-reference { background: var(--wash); padding: 16px 18px; border-radius: 12px; scroll-margin: 12px; }
.short-reference > h3 { color: var(--accent-active); }
.short-reference:focus { outline: none; }
.short-explanation { border-top: 1px solid #dfe6f1; margin-top: 14px; padding-top: 14px; color: #36465f; }
.short-explanation :deep(.qx-markdown-answer) { font-size: inherit; line-height: inherit; }
.short-explanation :deep(.qx-markdown-answer > :first-child) { margin-top: 0; }
.short-explanation :deep(.qx-markdown-answer > :last-child) { margin-bottom: 0; }
@media (max-width: 600px) {
  .short-reference { padding: 14px; }
  .short-hint { font-size: 12px; }
}
</style>
