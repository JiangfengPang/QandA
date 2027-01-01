<script setup lang="ts">
import { computed } from 'vue';
import { BookX, ChevronRight, Star } from '@lucide/vue';
import type { StatsPayload } from '../types/stats';
import { answeredCountForDisplay } from '../types/stats';
import { formatDuration } from '../utils/duration';

const { stats } = defineProps<{ stats: StatsPayload }>();
const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' });
const days = computed(() => stats.dailyTrend.map(day => {
  const date = new Date(day.date + 'T12:00:00');
  return { ...day, weekday: weekday.format(date), number: date.getDate() };
}));
const activeDays = computed(() => days.value.filter(day => day.answerCount > 0).length);
</script>

<template>
  <aside class="overview" aria-labelledby="overview-title">
    <div class="home-title">
      <h2 id="overview-title">学习概览</h2>
      <RouterLink to="/stats">详细统计<ChevronRight :size="16" aria-hidden="true" /></RouterLink>
    </div>
    <dl class="totals">
      <div>
        <dt>已做题数</dt>
        <dd>{{ answeredCountForDisplay(stats).toLocaleString() }}</dd>
      </div>
      <div>
        <dt>正确率</dt>
        <dd>{{ stats.answerCount ? stats.accuracy + '%' : '—' }}</dd>
      </div>
      <div>
        <dt>学习时长</dt>
        <dd class="time">{{ formatDuration(stats.totalDurationSeconds) }}</dd>
      </div>
    </dl>

    <div v-if="days.length" class="week">
      <p>近 7 天练习 <strong>{{ activeDays }}</strong> 天</p>
      <ol aria-label="最近七天练习记录">
        <li v-for="(day, i) in days" :key="day.date" :title="day.label + '，作答 ' + day.answerCount + ' 次'">
          <span>{{ day.weekday }}</span>
          <time
            :datetime="day.date"
            :class="{ studied: day.answerCount > 0 }"
            :aria-current="i === days.length - 1 ? 'date' : undefined"
            :aria-label="day.label + '，作答 ' + day.answerCount + ' 次'"
          >{{ day.number }}</time>
        </li>
      </ol>
    </div>
    <nav class="review-links" aria-label="专项复盘">
      <RouterLink to="/wrongs">
        <BookX :size="20" color="#cd604f" aria-hidden="true" />
        错题本
        <span>{{ stats.wrongQuestionCount.toLocaleString() }} 题</span>
        <ChevronRight :size="17" aria-hidden="true" />
      </RouterLink>
      <RouterLink to="/favorites">
        <Star :size="20" color="#ca8c10" aria-hidden="true" />
        我的收藏
        <span>{{ stats.favoriteCount.toLocaleString() }} 题</span>
        <ChevronRight :size="17" aria-hidden="true" />
      </RouterLink>
    </nav>
  </aside>
</template>

<style scoped>
.overview { min-width: 0; font-variant-numeric: tabular-nums; }
.totals {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 0;
  border-bottom: 1px solid var(--line);
}
.totals dt { color: var(--muted); font-size: 14px; }
.totals dd {
  margin-top: 5px;
  line-height: 36px;
  font-weight: 650;
  font-size: 28px;
  letter-spacing: -.03em;
}
.totals .time { font-size: 22px; }
.week { padding-block: 24px 28px; }
.week p { font-size: 15px; font-weight: 550; }
.week strong { color: var(--accent); }
.week ol {
  display: flex;
  padding: 0;
  margin: 18px 0 0;
  list-style: none;
  justify-content: space-between;
  text-align: center;
}
.week li { display: grid; justify-items: center; gap: 8px; }
.week span { color: var(--muted); font-size: 12px; }
.week time {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--wash);
  font-size: 14px;
  color: #59677d;
  font-weight: 550;
}
.week [aria-current="date"] {
  box-shadow: inset 0 0 0 1.5px var(--accent);
  color: var(--accent);
  background: white;
}
.week .studied { background: var(--accent); color: white; }
.week .studied[aria-current="date"] { outline: 1px solid var(--accent); outline-offset: 2px; }
.review-links a {
  display: flex;
  align-items: center;
  min-height: 64px;
  gap: 12px;
  font-weight: 550;
  border-top: 1px solid var(--line);
}
.review-links span {
  margin-left: auto;
  font-size: 14px;
  color: var(--muted);
  font-weight: 400;
}
.review-links svg:last-child { color: #8d9ab0; }
.review-links a:hover, .review-links a:hover svg:last-child { color: var(--accent); }

@media (max-width: 960px) and (min-width: 801px), (max-width: 360px) {
  .week time { width: 30px; height: 30px; }
  .totals { gap: 8px; }
  .totals .time { font-size: 19px; }
}
</style>
