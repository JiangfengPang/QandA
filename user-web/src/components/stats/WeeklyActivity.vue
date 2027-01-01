<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import type { DailyTrend } from '../../types/stats';

const { days } = defineProps<{ days: DailyTrend[] }>();
const route = useRoute();
const showAccuracy = computed(() => route.query.trend === 'accuracy');
const answerQuery = computed(() => ({ ...route.query, trend: undefined }));
const accuracyQuery = computed(() => ({ ...route.query, trend: 'accuracy' }));
const selectedDate = shallowRef('');
const selectedDay = computed(() => days.find(day => day.date === selectedDate.value) || days.at(-1));
const total = computed(() => days.reduce((sum, day) => sum + day.answerCount, 0));
const maximum = computed(() => showAccuracy.value
  ? 100
  : Math.max(1, ...days.map(day => day.answerCount))
);

const series = computed(() => days.map((day) => {
  const value = showAccuracy.value ? day.accuracy : day.answerCount;
  return {
    ...day,
    value: showAccuracy.value ? (day.answerCount ? `${value}%` : '—') : value.toLocaleString(),
    height: `${value / maximum.value * 100}%`
  };
}));
</script>

<template>
  <section class="report-week">
    <div class="report-heading">
      <h2>近 7 天练习</h2>
      <nav class="report-tabs" aria-label="趋势指标">
        <RouterLink :to="{ query: answerQuery }" :aria-current="!showAccuracy ? 'page' : 'false'" replace>答题量</RouterLink>
        <RouterLink :to="{ query: accuracyQuery }" :aria-current="showAccuracy ? 'page' : 'false'" replace>正确率</RouterLink>
      </nav>
    </div>
    <p class="report-day" aria-live="polite">
      <template v-if="selectedDay">
        <time :datetime="selectedDay.date">{{ selectedDay.label }}</time>
        <template v-if="selectedDay.answerCount">
          已答 {{ selectedDay.answerCount }} 题，答对 {{ selectedDay.correctCount }} 题，正确率 {{ selectedDay.accuracy }}%
        </template>
        <template v-else>暂无练习记录</template>
      </template>
      <template v-else>本周暂无练习记录</template>
    </p>

    <div v-if="series.length" class="report-bars" role="group" aria-label="按日查看练习记录">
      <button
        v-for="(day, index) in series"
        :key="day.date"
        type="button"
        class="report-day-picker"
        :aria-pressed="selectedDay?.date === day.date"
        :aria-label="`${day.label}，答题 ${day.answerCount} 道${day.answerCount ? '，正确率 ' + day.accuracy + '%' : ''}`"
        @click="selectedDate = day.date"
        @focus="selectedDate = day.date"
      >
        <span class="report-value">{{ day.value }}</span>
        <span class="report-track"><span :style="{ height: day.height }"></span></span>
        <span class="report-label">{{ index === series.length - 1 ? '今天' : day.label }}</span>
      </button>
    </div>
    <p v-if="total" class="report-week-total">近 7 天共作答 {{ total.toLocaleString() }} 次</p>
  </section>
</template>
