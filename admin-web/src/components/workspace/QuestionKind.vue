<script setup lang="ts">
import { BookOpenText, CircleDot, FileText, ListChecks, PenLine, TextCursorInput, ToggleLeft } from '@lucide/vue';
import { questionTypes, type QuestionType } from './types';

defineProps<{ type: QuestionType }>();
const icons = {
  single: CircleDot, multiple: ListChecks, judge: ToggleLeft, fill: TextCursorInput,
  short: PenLine, python: FileText, reading: BookOpenText
};
</script>

<template>
  <span class="question-kind"><component :is="icons[type]" :size="16" aria-hidden="true" />{{ questionTypes[type] }}</span>
</template>

<style scoped>
.question-kind { display: flex; align-items: center; gap: 9px; }
.question-kind svg { flex: none; stroke-width: 1.8; opacity: .84; }
</style>
