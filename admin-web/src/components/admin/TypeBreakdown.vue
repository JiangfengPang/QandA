<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { ChevronRight } from '@lucide/vue';
import { questionTypes } from '../workspace/types';

type Entry = { type: string; count: number; label: string };
const props = defineProps<{ items: Entry[] }>();
const colors = ['#3267e8', '#19af98', '#f4ac42', '#9371db', '#ec7490', '#5aaedb', '#91ac40'];
const focus = shallowRef('');
const total = computed(() => props.items.reduce((count, item) => count + item.count, 0));
const rows = computed(() => {
  let start = 0;
  return props.items.filter(item => item.count > 0).sort((a,b) => b.count - a.count).map((item, i) => {
    const percent = 100 * item.count / total.value;
    const row = { ...item, color: colors[i % colors.length], start, percent };
    start += percent;
    return row;
  });
});
const current = computed(() => rows.value.find(item => item.type === focus.value));
const format = (n: number) => n < 0.01 ? '<0.01%' : Number(n.toFixed(n < 1 ? 2 : 1)) + '%';
</script>

<template>
  <section aria-label="题型分布">
    <h2>题型分布</h2>
    <div v-if="!rows.length" class="empty">添加题目后，可在这里查看各题型占比。</div>
    <template v-else>
      <div class="ring" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <circle v-for="row in rows" :key="row.type" cx="60" cy="60" r="50" pathLength="100" fill="none"
            :stroke="row.color" :stroke-width="focus === row.type ? 17 : 14" :opacity="focus && focus !== row.type ? .35 : 1"
            :stroke-dasharray="row.percent + ' ' + (100 - row.percent)" :stroke-dashoffset="-row.start"
            @mouseenter="focus = row.type" @mouseleave="focus = ''"/>
        </svg>
        <div><strong>{{ (current?.count ?? total).toLocaleString() }}</strong><span>{{ current?.label ?? '题目总数' }}</span></div>
      </div>
      <div class="types">
        <component :is="Object.hasOwn(questionTypes, row.type) ? 'RouterLink' : 'div'" v-for="row in rows" :key="row.type"
          :to="{ path: '/workspace', query: { kind: row.type } }" class="type-row"
          @focus="focus = row.type" @blur="focus = ''" @mouseenter="focus = row.type" @mouseleave="focus = ''">
          <i :style="{ background: row.color }" />
          {{ row.label }}
          <b>{{ row.count.toLocaleString() }}</b>
          <span>{{ format(row.percent) }}</span>
          <ChevronRight v-if="Object.hasOwn(questionTypes, row.type)" :size="14" />
        </component>
      </div>
    </template>
  </section>
</template>

<style scoped>
h2 { font-size: 18px; margin: 0; font-weight: 620; }
.empty { margin: 80px 0; color: var(--muted); text-align: center; }
.ring {
  display: grid; place-items: center; width: clamp(174px,23.5vh,232px); aspect-ratio: 1; margin: 22px auto 21px;
  position: relative;
}
.ring svg { width: 100%; transform: rotate(-90deg); }
.ring circle { transition: stroke-width .17s, opacity .17s; }
.ring div { display: grid; text-align: center; gap: 2px; pointer-events: none; position: absolute; }
.ring strong { font-size: clamp(25px,2.15vw,32px); line-height: 1.25; letter-spacing: -.8px; }
.ring span, .type-row span { font-size: 13px; color: var(--muted); }
.type-row {
  display: grid; grid-template-columns: 10px 1fr auto 62px 15px; gap: 12px; align-items: center; color: #354968;
  min-height: 42px; text-decoration: none; font-size: 14px; padding: 0 6px 0 9px; margin-left: -9px; border-radius: 7px;
}
.type-row i { width: 9px; height: 9px; border-radius: 3px; }
.type-row b { font-weight: 600; }
.type-row span { text-align: right; }
.type-row svg { color: #95a4bb; }
a.type-row:hover, a.type-row:focus-visible { color: var(--blue); background: var(--subtle); }
@media(max-height: 800px) { .ring { margin: 15px auto; } .type-row { min-height: 38px; } }
</style>
