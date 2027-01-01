<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, shallowRef } from 'vue';
import { ArrowUpRight, BookOpenText, ChartNoAxesColumn, CheckCheck, ChevronRight, Files, LibraryBig, RefreshCw, Users } from '@lucide/vue';
import { api } from '../api/request';
import type { SubjectNode } from '../components/workspace/types';
import PageHeader from '../components/admin/PageHeader.vue';
import BookCover from '../components/admin/BookCover.vue';
import MetricStrip from '../components/admin/MetricStrip.vue';
import TypeBreakdown from '../components/admin/TypeBreakdown.vue';

type Stats = {
  userCount: number; subjectCount: number; bankCount: number; questionCount: number; answerCount: number;
  questionTypeCounts: Array<{ type: string; label: string; count: number }>;
};

const stats = shallowRef<Stats>();
const subjects = shallowRef<SubjectNode[]>([]);
const order = shallowRef<'default' | 'count'>('default');
const busy = shallowRef(false);
const error = shallowRef('');
const controller = new AbortController();

const rows = computed(() => {
  const data = subjects.value.map(item => ({
    ...item, count: item.banks.reduce((sum,b) => sum + b.questionCount, 0),
    published: item.isActive ? item.banks.filter(bank => bank.isActive).length : 0
  }));
  return order.value === 'count' ? data.sort((a,b) => b.count - a.count) : data;
});
const largest = computed(() => Math.max(1, ...rows.value.map(row => row.count)));
const metrics = computed(() => {
  if (!stats.value) return [];
  const { userCount, subjectCount, bankCount, questionCount, answerCount } = stats.value;
  const ratio = (n: number, d: number) => d ? (n / d).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '—';
  return [
    { label: '科目', value: subjectCount.toLocaleString(), icon: LibraryBig, color: '#335ed8', hint: '每科平均 ' + ratio(bankCount, subjectCount) + ' 个题库' },
    { label: '题库', value: bankCount.toLocaleString(), icon: BookOpenText, color: '#008977', hint: '每库平均 ' + ratio(questionCount, bankCount) + ' 道题' },
    { label: '题目', value: questionCount.toLocaleString(), icon: Files, color: '#a76816', hint: '每题平均作答 ' + ratio(answerCount, questionCount) + ' 次' },
    { label: '用户账号', value: userCount.toLocaleString(), icon: Users, color: '#8760c6', hint: '含学生和管理员' },
    { label: '累计答题', value: answerCount.toLocaleString(), icon: CheckCheck, color: '#1981aa', hint: '每个账号平均 ' + ratio(answerCount, userCount) + ' 次' }
  ];
});
async function load() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const { signal } = controller;
    const [data, catalog] = await Promise.all([
      api.get<Stats>('/admin/dashboard', { signal }), api.get<SubjectNode[]>('/admin/tree', { signal })
    ]);
    stats.value = data;
    subjects.value = catalog;
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause instanceof Error ? cause.message : '无法获取统计数据';
  } finally {
    busy.value = false;
  }
}
onMounted(load);
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <section class="admin-page overview">
    <PageHeader title="仪表盘">
      <button type="button" class="admin-btn" :disabled="busy" @click="load"><RefreshCw :size="15"/>刷新</button>
      <RouterLink to="/workspace" class="admin-btn primary"><BookOpenText :size="16"/>进入题库工作台</RouterLink>
    </PageHeader>

    <div v-if="error" class="issue" role="alert">{{ error }}<button type="button" class="admin-btn" @click="load">重试</button></div>
    <div v-if="!stats && busy" class="placeholder" role="status">正在统计题库和答题数据…</div>
    <template v-if="stats">
      <MetricStrip :metrics="metrics"/>
      <div class="board">
        <section class="catalog">
          <header>
            <h2>科目与题库</h2>
            <div v-if="rows.length > 1" class="order" role="group" aria-label="科目排序">
              <button :aria-pressed="order === 'default'" @click="order = 'default'">目录顺序</button>
              <button :aria-pressed="order === 'count'" @click="order = 'count'">题量优先</button>
            </div>
          </header>
          <div v-if="!rows.length" class="placeholder">
            还没有科目，<RouterLink to="/workspace">前往工作台创建</RouterLink>
          </div>
          <template v-else>
            <div class="subject columns"><span>科目名称</span><span>已启用 / 题库</span><span>题目数量</span></div>
            <RouterLink v-for="row in rows" :key="row.id" class="subject row"
              :to="{ path: '/workspace', query: { subjectId: row.id } }">
              <div class="name"><BookCover :id="row.id" :color="row.color"/><strong :title="row.name">{{ row.name }}</strong></div>
              <span v-if="row.isActive">{{ row.published }} <em>/ {{ row.bankCount }}</em></span>
              <span v-else class="disabled">已停用</span>
              <div class="volume"><b>{{ row.count.toLocaleString() }}</b><i><u :style="{width: (row.count / largest * 100) + '%'}" /></i></div>
              <ChevronRight :size="16"/>
            </RouterLink>
          </template>
          <RouterLink class="activity-link" to="/activity">
            <ChartNoAxesColumn :size="17"/>查看答题趋势与活跃用户 <ArrowUpRight :size="15" />
          </RouterLink>
        </section>
        <TypeBreakdown :items="stats.questionTypeCounts ?? []"/>
      </div>
    </template>
  </section>
</template>

<style scoped>
.board { margin-top: 30px; display: grid; grid-template-columns: minmax(0,1.8fr) minmax(304px,1fr); gap: clamp(28px,3vw,52px); }
.catalog { border-right: 1px solid var(--line); padding-right: clamp(28px,3vw,52px); }
.catalog header, .name, .volume, .order, .issue, .activity-link { display: flex; align-items: center; gap: 12px; }
.catalog header { justify-content: space-between; margin-bottom: 18px; }
.catalog h2 { font-size: 18px; font-weight: 620; margin: 0; }
.order { background: #eff3f9; padding: 3px; border-radius: 8px; gap: 2px; }
.order button { color: #566984; font-size: 12px; border-radius: 6px; background: none; border: 0; height: 26px; padding: 0 11px; }
.order button:hover { color: var(--blue); }
.order button[aria-pressed=true] { background: white; color: var(--blue); font-weight: 570; box-shadow: 0 1px 3px #20395f1c; }
.issue { color: var(--danger); margin: 12px 0; }
.placeholder { padding: 90px 0; text-align: center; color: var(--muted); }
.placeholder a, .activity-link { color: var(--blue); }
.subject {
  display: grid;
  grid-template-columns: minmax(0,1fr) 23% 30% 16px;
  padding: 0 15px;
  gap: 12px;
  align-items: center;
}
.columns { height: 41px; color: #5a6d87; font-size: 13px; background: var(--subtle); border-radius: 8px; }
.row { border-bottom: 1px solid var(--line); min-height: 69px; color: #304464; text-decoration: none; }
.row:hover { background: #f6f9ff; }
.row:hover strong, .row:hover svg { color: var(--blue); }
.name strong { font-size: 14px; font-weight: 550; color: #1a2d4a; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.row em { font-style: normal; font-size: 13px; color: var(--muted); }
.disabled { color: #99601d; font-size: 13px; }
.row svg { color: #93a3ba; }
.volume b { min-width: 4ch; font-weight: 580; }
.volume i { flex: 1; display: block; height: 6px; max-width: 160px; border-radius: 9px; background: #eef2f9; }
.volume u { display: block; height: 100%; border-radius: inherit; background-color: #7198f5; }
.activity-link { text-decoration: none; width: fit-content; font-size: 13px; gap: 7px; margin: 22px 0 0; }
.activity-link:hover { text-decoration: underline; text-underline-offset: 4px; }
@media (max-width: 1320px) {
  .board { gap: 27px; }
  .catalog { padding-right: 27px; }
  .subject { grid-template-columns: minmax(0,1fr) 23% 25% 14px; padding-inline: 10px; gap: 8px; }
}
@media (max-height: 800px) { .board { margin-top: 22px; } .row { min-height: 60px; } }
</style>
