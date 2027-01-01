<script setup lang="ts">
import { useId } from 'vue';
import { supportsAnswerSwitch } from '../../utils/answerHaptics';

defineProps<{ haptics?: boolean; disabled?: boolean; checked?: boolean }>();
defineEmits<{ activate: [] }>();
const id = useId();
</script>

<template>
  <!-- Let Safari activate a mounted switch directly from the user's tap on its label. -->
  <label v-if="supportsAnswerSwitch && haptics" class="answer-switch" :aria-disabled="disabled" :for="id">
    <input :id="id" type="checkbox" switch :disabled="disabled" :checked="checked" @change="$emit('activate')" />
    <slot />
  </label>
  <button v-else type="button" :disabled="disabled" :aria-pressed="checked" @click="$emit('activate')">
    <slot />
  </button>
</template>

<style scoped>
.answer-switch { position: relative; cursor: pointer; user-select: none; }
.answer-switch[aria-disabled=true] { cursor: default; }
.answer-switch input {
  position: absolute;
  left: 0;
  top: 0;
  opacity: 0;
  pointer-events: none;
  appearance: auto;
}
.answer-switch:has(input:focus-visible) { outline: 3px solid #7696f2; outline-offset: 2px; }
</style>
