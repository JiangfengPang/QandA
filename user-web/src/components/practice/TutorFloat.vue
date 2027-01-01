<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { Sparkles } from '@lucide/vue';

const props = defineProps<{ userId: string }>();
const emit = defineEmits<{ pause: []; open: [] }>();
const area = useTemplateRef<HTMLDivElement>('area');
const key = 'qanda:tutor-position:' + props.userId;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function restore() {
  try {
    const point = JSON.parse(localStorage.getItem(key) || 'null');
    if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) return { x: clamp(point.x), y: clamp(point.y) };
  } catch { /* Private browsing can block storage. */ }
  return { x: 1, y: 1 };
}
const point = ref(restore());
const moving = ref(false);
let drag: { id: number; x: number; y: number; left: number; top: number; width: number; height: number } | undefined;
let suppressClick = false;

function start(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || !area.value) return;
  emit('pause');
  const button = event.currentTarget as HTMLButtonElement;
  button.setPointerCapture(event.pointerId);
  suppressClick = false;
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, left: point.value.x, top: point.value.y,
    width: Math.max(1, area.value.clientWidth - button.offsetWidth),
    height: Math.max(1, area.value.clientHeight - button.offsetHeight)
  };
}
function move(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!moving.value && Math.hypot(dx,dy) < 6) return;
  moving.value = suppressClick = true;
  point.value = { x: clamp(drag.left + dx / drag.width), y: clamp(drag.top + dy / drag.height) };
}
function finish(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return;
  drag = undefined;
  if (!moving.value) return;
  moving.value = false;
  try { localStorage.setItem(key, JSON.stringify(point.value)); } catch { /* Session only. */ }
}
function activate(event: MouseEvent) {
  if (!suppressClick || event.detail === 0) emit('open');
  suppressClick = false;
}
</script>

<template>
  <div ref="area" class="tutor-area">
    <button type="button" class="tutor-trigger" :class="{ moving }" aria-label="AI 讲题" title="AI 讲题 · 可拖动" aria-haspopup="dialog"
      :style="{ left: point.x*100+'%', top: point.y*100+'%', transform: 'translate(' + (-100*point.x) + '%, ' + (-100*point.y) + '%)' }"
      @pointerdown="start" @pointermove="move" @pointerup="finish" @pointercancel="finish" @lostpointercapture="finish"
      @contextmenu.prevent @click="activate">
      <Sparkles :size="21" :stroke-width="1.9" aria-hidden="true" />
      <span>AI 讲题</span>
    </button>
  </div>
</template>

<style scoped>
.tutor-area {
  position: fixed; z-index: 35; pointer-events: none;
  inset: calc(12px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right))
         calc(88px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));
}
.tutor-trigger {
  position: absolute; width: 58px; height: 58px; padding: 0; border-radius: 50%;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  border: 1px solid #ffffff91; color: #fff; cursor: pointer; pointer-events: auto; touch-action: none;
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
  font: 600 11px/1.25 var(--qx-font-sans); letter-spacing: .02em;
  background: radial-gradient(ellipse at 22% 0%,#649bff,transparent 62%), linear-gradient(140deg,#295be5 30%,#6242d7);
  box-shadow: 0 5px 16px #2948bc40, inset 0 1px 2px #ffffff50;
}
.tutor-trigger > * { pointer-events: none; }
.tutor-trigger.moving { cursor: grabbing; box-shadow: 0 9px 22px #233db450; }
.tutor-trigger:focus-visible { outline: 3px solid #8cb5ff; outline-offset: 3px; }
@media (min-width: 981px) { .tutor-area { inset: 24px 30px 32px; } }
@media (max-height: 460px) { .tutor-area { bottom: 68px; } }
</style>
