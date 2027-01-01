<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { ChartColumn, Table2 } from '@lucide/vue';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { init, use, type ECharts } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

use([BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);
const props = defineProps<{ trend: { date: string; label: string; answerCount: number; activeUserCount: number; accuracy: number }[] }>();
const tabular = defineModel<boolean>('tabular', { required: true });
const newestFirst = computed(() => [...props.trend].reverse());
const plot = useTemplateRef('plot');
let chart: ECharts | undefined;
let observer: ResizeObserver | undefined;
const blue = '#4077ec';
const green = '#0da58d';

function draw() {
  if (!plot.value?.clientWidth || tabular.value) return;
  if (!chart) chart = init(plot.value);
  chart.setOption({
    animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    animationDuration: 300,
    color: [blue, green],
    tooltip: { trigger: 'axis', confine: true, renderMode: 'richText', axisPointer: { type: 'shadow', shadowStyle: { color: '#779fff10' } } },
    legend: { top: 7, left: 0, itemHeight: 9, itemWidth: 14, itemGap: 23, textStyle: { fontSize: 12, color: '#576a86' } },
    grid: { top: 52, right: 10, bottom: 5, left: 5, containLabel: true },
    xAxis: {
      type: 'category', data: props.trend.map(item => item.label),
      axisLine: { lineStyle: { color: '#dfe6f2' } }, axisTick: { show: false },
      axisLabel: { color: '#657694', margin: 13, hideOverlap: true }
    },
    yAxis: [
      { type: 'value', minInterval: 1, axisLabel: { color: blue }, splitLine: { lineStyle: { color: '#e8edf5', type: 'dashed' } } },
      { type: 'value', minInterval: 1, axisLabel: { color: green }, splitLine: { show: false } }
    ],
    series: [
      { name: '答题次数', type: 'bar', yAxisIndex: 0, barMaxWidth: 34, barWidth: '52%',
        data: props.trend.map(item => item.answerCount), itemStyle: { borderRadius: [4,4,0,0] } },
      { name: '活跃人数', type: 'line', yAxisIndex: 1, symbolSize: 6, lineStyle: { width: 2.5 },
        data: props.trend.map(item => item.activeUserCount) }
    ]
  });
}
onMounted(() => {
  observer = new ResizeObserver(() => {
    if (!plot.value?.clientWidth) return;
    if (chart) chart.resize();
    else draw();
  });
  if (plot.value) observer.observe(plot.value);
  draw();
});
watch([() => props.trend, tabular], draw, { flush: 'post' });
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose(); });
</script>

<template>
  <section class="trend">
    <header>
      <h2>答题趋势</h2>
      <button class="admin-btn" @click="tabular = !tabular">
        <component :is="tabular ? ChartColumn : Table2" :size="15"/>{{ tabular ? '查看图表' : '每日明细' }}
      </button>
    </header>
    <div v-show="!tabular" ref="plot" class="surface" role="img" aria-label="每日答题次数和活跃人数，数据可在每日明细中查看"></div>
    <div v-if="tabular" class="surface" tabindex="0">
      <table>
        <thead><tr><th>日期</th><th>答题次数</th><th>活跃人数</th><th>正确率</th></tr></thead>
        <tbody>
          <tr v-for="item in newestFirst" :key="item.date">
            <td>{{ item.date }}</td><td>{{ item.answerCount.toLocaleString() }}</td><td>{{ item.activeUserCount.toLocaleString() }}</td>
            <td>{{ item.answerCount ? item.accuracy + '%' : '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.trend { min-width: 0; }
header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
h2 { font-size: 18px; font-weight: 620; margin: 0; }
button { height: 31px; padding: 0 9px; font-size: 13px; }
.surface { height: var(--chart-height); overflow: auto; scrollbar-width: thin; }
table { width: 100%; border-spacing: 0; text-align: right; font-size: 13px; }
th, td { padding: 8px 15px; border-bottom: 1px solid var(--line); }
th { position: sticky; top: 0; background: var(--subtle); font-weight: 550; color: var(--muted); }
th:first-child, td:first-child { text-align: left; }
</style>
