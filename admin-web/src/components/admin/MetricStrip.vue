<script setup lang="ts">
import type { Component } from 'vue';

defineProps<{ metrics: ReadonlyArray<{
  label: string; value: string; hint: string; icon: Component; color: string;
}> }>();
</script>

<template>
  <dl class="metric-strip">
    <div v-for="metric in metrics" :key="metric.label">
      <dt><component :is="metric.icon" :size="17" :style="{ color: metric.color }" aria-hidden="true"/>{{ metric.label }}</dt>
      <dd>{{ metric.value }}</dd>
      <dd class="hint">{{ metric.hint }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.metric-strip {
  margin: 0;
  padding: 6px 0 28px;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0,1fr);
  border-bottom: 1px solid var(--line);
}
.metric-strip div + div { border-left: 1px solid var(--line); padding-left: clamp(18px,2.7vw,55px); }
dt { display: flex; align-items: center; gap: 8px; font-size: 14px; color: #495c77; }
dd { font-weight: 640; line-height: 1.15; margin: 9px 0 5px; font-size: clamp(27px,2.3vw,36px); letter-spacing: -.6px; }
.hint { line-height: 1.5; margin: 0; font-weight: 420; color: var(--muted); font-size: 12.5px; letter-spacing: 0; }
@media (max-width: 1390px) {
  .metric-strip div + div { padding-left: 18px; }
  .hint { font-size: 12px; }
  dt { font-size: 13px; gap: 6px; }
}
@media (max-height: 800px) { .metric-strip { padding: 2px 0 21px; } }
</style>
