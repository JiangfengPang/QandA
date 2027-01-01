<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from 'vue';
import type { QuestionOption } from '../../utils/question';
import TutorFloat from './TutorFloat.vue';
import { Sparkles } from '@lucide/vue';
import { useAuthStore } from '../../stores/auth';

const TutorPanel = defineAsyncComponent(() => import('./TutorPanel.vue'));
const props = defineProps<{
  question: { id: string; type: string; options?: QuestionOption[]; readingQuestion?: string; stem?: string; question?: string };
  inline?: boolean;
  selected?: string;
  correct?: boolean;
  answered?: boolean;
}>();
const emit = defineEmits<{ pause: [] }>();
const auth = useAuthStore();
const open = ref(false);
watch(() => [props.question.id, auth.user?.id, auth.user?.aiTutorEnabled], () => { open.value = false; });
</script>

<template>
  <template v-if="auth.user?.aiTutorEnabled && question.type !== 'python' && question.type !== 'markdown'">
    <Teleport v-if="!inline" to="body">
      <TutorFloat :key="auth.user.id" :user-id="auth.user.id" @pause="emit('pause')" @open="emit('pause'); open = true" />
    </Teleport>
    <button v-else type="button" class="tutor-trigger" aria-haspopup="dialog" @pointerdown="emit('pause')" @click="emit('pause'); open = true">
      <Sparkles :size="16" aria-hidden="true" />AI 讲题
    </button>
    <Teleport v-if="open" to="body">
      <TutorPanel :question-id="question.id" :type="question.type" :stem="question.readingQuestion || question.question || question.stem || ''"
        :options="question.options" :selected="selected" :correct="correct" :answered="answered" @close="open = false" />
    </Teleport>
  </template>
</template>

<style scoped>
button.tutor-trigger {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  padding: 0 10px; min-height: 34px; border-radius: 10px; border: 0;
  background: linear-gradient(115deg,#e9f1ff,#f0edff); color: #394fca;
  font: 600 14px/1.3 var(--qx-font-sans); white-space: nowrap; cursor: pointer;
  touch-action: manipulation; flex-shrink: 0;
}
button.tutor-trigger:hover { background: #e0e7ff; }
button.tutor-trigger:active { transform: scale(.97); }
</style>
