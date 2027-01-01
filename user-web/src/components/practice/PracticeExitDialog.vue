<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef, watchPostEffect } from 'vue';
import { ArrowRight } from '@lucide/vue';

const props = defineProps<{
  show: boolean;
  intent: 'leave' | 'finish';
  answered: number;
  unanswered: number;
  hasShort: boolean;
  drafts: number;
  canSave: boolean;
  busy: boolean;
  error?: string;
}>();
const emit = defineEmits<{ continue: []; save: []; submit: []; locate: [] }>();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');

watchPostEffect(() => {
  if (props.show) dialog.value?.showModal();
  else dialog.value?.close();
});
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog
    ref="dialog"
    class="practice-exit"
    aria-labelledby="exit-title"
    aria-describedby="exit-count exit-note"
    :aria-busy="busy"
    @cancel.prevent="!busy && emit('continue')"
  >
    <h2 id="exit-title">{{ intent === 'finish' ? '提交本次练习？' : '离开本次练习？' }}</h2>
    <div class="progress-row">
      <p id="exit-count">
        {{ hasShort ? '已完成' : '已答' }} <strong>{{ answered }}</strong> 题<span v-if="unanswered">，还有 <strong>{{ unanswered }}</strong> 题{{ hasShort ? '未完成' : '未答' }}</span>
      </p>
      <button v-if="unanswered" class="locate" type="button" :disabled="busy" @click="emit('locate')">
        {{ hasShort ? '去第一道未完成题' : '去第一道未答题' }} <ArrowRight :size="15" aria-hidden="true" />
      </button>
    </div>
    <p id="exit-note" class="note">
      <template v-if="drafts">有 {{ drafts }} 题待确认，提交时不计分。</template>
      <template v-if="hasShort">简答题查看参考答案即完成，不计入正确率。</template>
      <template v-if="canSave">暂存退出后，可以在本机继续练习。</template>
      <template v-else>提交后将结束本次练习。</template>
    </p>
    <p v-if="error" role="alert">{{ error }}</p>
    <footer>
      <button type="button" class="study-button resume" autofocus :disabled="busy" @click="emit('continue')">
        继续答题
      </button>
      <button
        v-if="canSave"
        type="button"
        class="study-button"
        :class="{ 'study-button--primary': intent === 'leave' }"
        :disabled="busy"
        @click="emit('save')"
      >
        暂存退出
      </button>
      <button
        type="button"
        class="study-button"
        :class="{ 'study-button--primary': intent === 'finish' || !canSave }"
        :disabled="busy"
        @click="emit('submit')"
      >
        提交并结束
      </button>
    </footer>
  </dialog>
</template>

<style scoped>
.practice-exit {
  width: min(462px, 100% - 24px);
  max-width: none;
  max-height: calc(100dvh - 32px);
  overscroll-behavior: contain;
  padding: clamp(18px, 5vw, 28px);
  border: 0;
  border-radius: 18px;
  color: var(--ink);
  background: white;
  box-shadow: 0 20px 64px #18253e26;
  font: 15px/1.65 'DM Sans Variable', var(--qx-font-sans);
}
.practice-exit::backdrop { background: #14203a66; }
h2, p { margin: 0; }
h2 { font-size: 21px; font-weight: 650; }
.progress-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0 10px;
  min-height: 44px;
  margin-top: 8px;
}
.locate {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
  padding: 0;
  font-size: 14px;
  font-weight: 550;
  color: var(--accent);
}
.note { color: var(--muted); font-size: 14px; }
[role="alert"] { margin-top: 12px; color: #ac3c34; }
footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 24px;
}
.resume { margin-right: auto; }
.study-button { padding-inline: clamp(8px, 3.3vw, 16px); }
button:focus-visible { outline: 3px solid #668af1; outline-offset: 2px; }
@media (max-width: 420px) {
  .study-button { flex-grow: 1; padding-inline: 6px; }
}
</style>
