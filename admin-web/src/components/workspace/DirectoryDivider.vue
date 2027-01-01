<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';

const emit = defineEmits<{ width: [width?: number] }>();
const handle = shallowRef<HTMLElement>();
const size = shallowRef<number>();
const moving = shallowRef(false);
const key = 'qanda-directory-width';
const minimum = 228;
const maximum = shallowRef(440);

function constrain() {
  // Leave room for the question columns on narrower laptop windows.
  maximum.value = Math.max(minimum, Math.min(440, window.innerWidth - 660));
  if (size.value) emit('width', Math.min(maximum.value, size.value));
}
function update(width?: number) {
  size.value = width && Math.round(Math.min(maximum.value, Math.max(minimum, width)));
  emit('width', size.value);
}
function persist() {
  moving.value = false;
  try {
    if (size.value) localStorage.setItem(key, String(size.value));
    else localStorage.removeItem(key);
  } catch {
    /* The width still applies for this session. */
  }
}
function start(event: PointerEvent) {
  if (event.button !== 0) return;
  handle.value?.setPointerCapture(event.pointerId);
  moving.value = true;
}
function drag(event: PointerEvent) {
  const panel = handle.value?.parentElement;
  if (panel && moving.value) update(event.clientX - panel.getBoundingClientRect().left);
}
function adjust(step: number) {
  update(step ? (handle.value?.parentElement?.offsetWidth || 280) + step : undefined);
  persist();
}
onMounted(() => {
  constrain();
  try {
    const stored = Number(localStorage.getItem(key));
    if (stored >= minimum && stored <= 440) update(stored);
  } catch {
    /* Use default width. */
  }
  window.addEventListener('resize', constrain);
});
onBeforeUnmount(() => window.removeEventListener('resize', constrain));
</script>

<template>
  <div
    ref="handle"
    class="divider"
    role="separator"
    aria-label="调整目录宽度"
    aria-orientation="vertical"
    tabindex="0"
    :aria-valuemin="minimum"
    :aria-valuemax="maximum"
    :aria-valuenow="Math.min(size || handle?.parentElement?.offsetWidth || 280, maximum)"
    :class="{ moving }"
    title="拖动调整目录宽度，双击恢复默认"
    @pointerdown.prevent="start"
    @pointermove="drag"
    @lostpointercapture="persist"
    @dblclick="adjust(0)"
    @keydown.left.prevent="adjust(-16)"
    @keydown.right.prevent="adjust(16)"
    @keydown.enter="adjust(0)"
  />
</template>

<style scoped>
.divider {
  position: absolute;
  z-index: 3;
  inset: 0 -5px 0 auto;
  width: 9px;
  cursor: col-resize;
  touch-action: none;
  outline: 0;
  user-select: none;
}
.divider::before {
  content: '';
  display: block;
  width: 2px;
  margin: auto;
  height: 100%;
}
.divider:is(:hover, :focus-visible, .moving)::before {
  background: #7194f3;
}
</style>
