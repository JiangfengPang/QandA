<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Check, ChevronDown, MousePointerClick, Timer } from '@lucide/vue';

defineProps<{ saving: boolean }>();
const delay = defineModel<0 | 1 | 1.5 | 2 | 5>({ required: true });
const emit = defineEmits<{ pause: [] }>();
const root = ref<HTMLDetailsElement>();
const choices = [0, 1, 1.5, 2, 5] as const;

function close(restoreFocus = false) {
  if (!root.value?.open) return;
  root.value.open = false;
  if (restoreFocus) root.value.querySelector('summary')?.focus();
}
function closeOutside(event: Event) {
  if (!root.value?.contains(event.target as Node)) close();
}
onMounted(() => {
  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('focusin', closeOutside);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeOutside);
  document.removeEventListener('focusin', closeOutside);
});
</script>

<template>
  <details ref="root" class="practice-pace" @keydown.esc.prevent="close(true)" @toggle="root?.open && emit('pause')">
    <summary :aria-label="'切题设置，' + (delay ? '答对后 ' + delay + ' 秒自动切题' : '手动切题')">
      <Timer v-if="delay" :size="18" /><MousePointerClick v-else :size="18" />
      <span>{{ delay ? '答对后 ' + delay + ' 秒' : '手动切题' }}</span>
      <ChevronDown :size="15" />
    </summary>
    <div class="pace-menu">
      <strong>答对后如何切题</strong>
      <button v-for="seconds in choices" :key="seconds" :disabled="saving" :aria-pressed="delay === seconds"
        @click="delay = seconds; close(true)">
        {{ seconds ? seconds + ' 秒后自动切题' : '手动切题' }}
        <Check v-if="delay === seconds" :size="16" />
      </button>
      <p>{{ saving ? '正在保存…' : '设置随账号同步，答错后停留。' }}</p>
    </div>
  </details>
</template>

<style scoped>
.practice-pace { position: relative; flex-shrink: 0; font-size: 14px; color: #4c5e79; }
summary, button { display: flex; align-items: center; gap: 7px; min-height: 40px; cursor: pointer; border-radius: 8px; }
summary { padding: 0 8px; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary:hover, details[open] summary, button:hover { background: var(--wash); color: var(--ink); }
details[open] summary svg:last-child { transform: rotate(180deg); }
.pace-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 5;
  width: 225px;
  border: 1px solid var(--line);
  background: white;
  border-radius: 14px;
  box-shadow: 0 10px 36px #172c531f;
  padding: 8px;
}
strong { display: block; color: var(--ink); margin: 6px 10px; }
button { width: 100%; padding: 0 11px; justify-content: space-between; color: inherit; }
button[aria-pressed=true] { color: var(--accent); background: #edf2ff; }
p { font-size: 12px; color: var(--muted); margin: 8px 10px 4px; }
@media (max-width: 660px) {
  summary { gap: 3px; padding: 0 6px; }
  summary span { display: none; }
  .pace-menu { right: -46px; }
}
</style>
