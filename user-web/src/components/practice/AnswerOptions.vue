<script setup lang="ts">
import { supportsAnswerSwitch } from '../../utils/answerHaptics';
import AnswerControl from './AnswerControl.vue';
import { computed } from 'vue';
import { Check, Minus, X } from '@lucide/vue';
import { normalizeAnswer } from '../../utils/answer';
import { choiceFeedback } from '../../utils/choiceFeedback';
import { judgeOptionDisplay, optionKeyDisplay, type NormalizedQuestionOption } from '../../utils/question';

const props = defineProps<{
  options: NormalizedQuestionOption[];
  type: string;
  selected: string[];
  answer: string[];
  submitted: boolean;
  haptics?: boolean;
}>();
const emit = defineEmits<{ choose: [key: string] }>();

const statusLabels = { pending: '已选', correct: '选对', solution: '正确答案', wrong: '错选', missed: '漏选' };

const choices = computed(() => {
  const result = props.submitted ? choiceFeedback(props.type, props.selected, props.answer) : null;
  return props.options.map(option => {
    const label = optionKeyDisplay(option, props.type);
    const [key] = normalizeAnswer(props.type === 'judge' ? label : option.key);
    const text = option.text || (props.type === 'judge' ? judgeOptionDisplay(label) : '');
    let status: keyof typeof statusLabels | undefined;
    if (result?.correct.includes(key)) status = 'correct';
    else if (result?.wrong.includes(key)) status = 'wrong';
    else if (result?.missed.includes(key)) status = props.type === 'multiple' ? 'missed' : 'solution';
    else if (!result && props.selected.includes(option.key)) status = 'pending';
    const selected = status === 'pending' || status === 'correct' || status === 'wrong';
    return { key: option.key, label, text, selected, status };
  });
});
</script>

<template>
  <div class="qx-option-list" role="group" aria-label="答题选项">
    <AnswerControl
      v-for="choice in choices"
      :key="choice.key"
      class="qx-option-button"
      :class="[choice.status, { selected: choice.selected }]"
      :haptics="haptics"
      :checked="type === 'multiple' || (supportsAnswerSwitch && haptics) ? choice.selected : undefined"
      :aria-description="submitted && choice.status ? statusLabels[choice.status] : undefined"
      :disabled="submitted"
      @activate="emit('choose', choice.key)"
    >
      <span class="option-marker" :class="{ multiple: type === 'multiple' }" aria-hidden="true">
        <X v-if="choice.status === 'wrong'" :size="16" />
        <Minus v-else-if="choice.status === 'missed'" :size="16" />
        <Check v-else-if="choice.status" :size="16" />
      </span>
      <span class="option-key">{{ choice.label }}.</span>
      <span class="option-text">{{ choice.text }}</span>
    </AnswerControl>
  </div>
</template>

<style scoped>
.qx-option-list {
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
}
.qx-option-list > .qx-option-button {
  display: flex;
  width: 100%;
  min-height: 46px;
  gap: 10px;
  align-items: baseline;
  padding: 11px 12px;
  border: 0;
  border-radius: 12px;
  color: #262e3a;
  background: var(--option-bg, transparent);
  text-align: start;
  font-size: var(--practice-option-size, 16px);
  line-height: 1.55;
  font-weight: 400;
  touch-action: manipulation;
}
.qx-option-button:disabled { cursor: default; opacity: 1; }
.option-marker {
  display: grid;
  place-items: center;
  flex: none;
  align-self: flex-start;
  width: 22px;
  height: 22px;
  margin-top: calc(.775em - 11px);
  border: 1.5px solid var(--status-ink, #98a5b8);
  border-radius: 50%;
  background: var(--status-ink, transparent);
  color: white;
}
.option-marker.multiple { border-radius: 6px; }
.option-marker .lucide { stroke-width: 3; }
.qx-option-list .qx-option-button .option-key {
  flex: none;
  width: auto;
  height: auto;
  background: transparent;
  color: var(--status-ink, #48556b);
  font-size: 1em;
  font-weight: 600;
}
.option-text { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (hover: hover) {
  .qx-option-button:enabled:hover:not(.pending) { --option-bg: #f3f6fc; }
}
.qx-option-button.pending { --status-ink: var(--accent); --option-bg: #e6eeff; }
.qx-option-button:is(.correct, .solution) { --status-ink: #087754; --option-bg: #dcf7eb; }
.qx-option-button.wrong { --status-ink: #c53143; --option-bg: #ffe7e9; }
.qx-option-button.missed { --status-ink: #975d09; --option-bg: #fff1d2; }

@media (max-width: 980px), (hover: none) and (pointer: coarse) and (max-device-width: 600px) {
  .qx-option-list { margin-inline: -8px; }
  .qx-option-list > .qx-option-button {
    gap: 8px;
    padding: 10px;
    font-size: var(--choice-size, 18px);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .qx-option-button, .option-marker { transition: background-color .14s, border-color .14s; }
}
</style>
