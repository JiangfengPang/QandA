<script setup lang="ts">
import { Check } from '@lucide/vue';
import { ElMessage } from 'element-plus/es/components/message/index';
import { decodeMarkdownCode, renderMarkdown } from '../../utils/markdown';
import { answerText } from './useQuestions';
import { documentBody, type QuestionRow } from './types';

defineProps<{ row: QuestionRow }>();

async function copyCode(event: MouseEvent) {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-md-copy="code"]');
  if (!button) return;
  try {
    await navigator.clipboard.writeText(decodeMarkdownCode(button.dataset.code || ''));
    ElMessage.success('代码已复制');
  } catch {
    ElMessage.warning('复制失败，请手动复制');
  }
}
</script>

<template>
  <article class="detail" @click="copyCode">
    <div
      v-if="row.type === 'reading' || row.type === 'python' || /[$`*#|]|\\[(\[]/.test(row.stem)"
      class="admin-markdown-body"
      v-html="renderMarkdown(row.stem)"
    />
    <template v-if="row.type === 'reading'">
      <details>
        <summary>阅读原文</summary>
        <p>{{ row.rawJson?.readingPassage }}</p>
      </details>
    </template>
    <ul v-if="row.type !== 'python' && row.options.length">
      <li v-for="option in row.options" :key="option.label" :class="{ correct: option.isCorrect }">
        <b>{{ option.label }}</b
        ><span>{{ option.content }}</span
        ><Check v-if="option.isCorrect" :size="16" aria-label="正确选项" />
      </li>
    </ul>
    <template v-if="row.type === 'python' || !row.options.length">
      <h4>{{ row.type === 'python' ? '文档正文' : '参考答案' }}</h4>
      <div
        v-if="row.type === 'python'"
        class="admin-markdown-body"
        v-html="renderMarkdown(documentBody(row))"
      />
      <p v-else class="correct">{{ answerText(row) || '暂未设置' }}</p>
    </template>
    <template v-if="row.explanation">
      <h4>解析</h4>
      <div class="admin-markdown-body" v-html="renderMarkdown(row.explanation)" />
    </template>
  </article>
</template>

<style scoped>
.detail {
  padding: 0 24px 20px calc(var(--serial) + var(--kind) + var(--cell));
  color: #35445c;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.detail ul {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 8px;
  margin: 0 0 12px;
}
.detail li {
  display: flex;
  gap: 10px;
  align-items: baseline;
}
.detail b {
  min-width: 18px;
}
.detail p,
.detail span {
  white-space: pre-wrap;
}
.detail p {
  margin: 5px 0;
}
.detail h4,
.detail summary {
  margin: 14px 0 4px;
  font-size: 13px;
  color: #62738b;
  font-weight: 500;
}
.detail summary {
  cursor: pointer;
  color: var(--blue);
}
.correct {
  color: #087654;
  font-weight: 600;
}
.admin-markdown-body {
  font-size: 14px;
  overflow: auto;
}
@container (max-width:520px) {
  .detail {
    padding: 12px;
  }
}
</style>
