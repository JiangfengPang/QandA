<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { Activity, CalendarCheck, ChartNoAxesColumn, ChevronRight, CircleCheck, Radio, RefreshCw, Users } from '@lucide/vue';
import { api } from '../api/request';
import PageHeader from '../components/admin/PageHeader.vue';
import ActivityTrend from '../components/admin/ActivityTrend.vue';
import MetricStrip from '../components/admin/MetricStrip.vue';
type ActivityAggregationStatus = {
  generatedAt: string;
  lagSeconds: number | null;
  lastRunAt: string | null;
  lastAnswerCreatedAt: string | null;
  lastError: string | null;
  processedCount: number;
};

type ActivityData = {
  onlineWindowMinutes: number;
  onlineWindowSeconds?: number;
  checkedAt: string;
  rangeDays?: number;
  online?: {
    effectiveUsers: number;
    validAccountTotal: number;
  };
  metrics?: {
    source: 'official_answers' | 'daily_aggregate' | 'daily_activity_stats';
    generatedAt: string;
  };
  activityAggregation: ActivityAggregationStatus;
  summary: {
    totalStudents: number;
    onlineCount: number;
    activeToday: number;
    activeRangeDays: number;
    activeSevenDays: number;
    answersToday: number;
    answersRangeDays: number;
    answersSevenDays: number;
    accuracyRangeDays: number;
    accuracySevenDays: number;
    durationRangeDays: number;
    durationSevenDays: number;
  };
  onlineUsers: Array<{ id: string; nickname: string; email: string | null; lastSeenAt: string }>;
  trend: Array<{ date: string; label: string; answerCount: number; activeUserCount: number; accuracy: number }>;
  topActiveUsers: Array<{
    id: string;
    nickname: string;
    email: string | null;
    answerCount: number;
    accuracy: number;
    durationSeconds: number;
  }>;
};

type ActivitySummaryData = Omit<ActivityData, 'onlineUsers' | 'topActiveUsers'>;
type ActivityDetailData = Pick<ActivityData, 'onlineUsers' | 'topActiveUsers'> & {
  activityAggregation?: ActivityAggregationStatus;
  checkedAt?: string;
  days?: number;
};


const days = shallowRef(14);
const tabular = shallowRef(false);
const overview = shallowRef<ActivitySummaryData>();
const breakdown = shallowRef<ActivityDetailData>();
const summaryLoading = shallowRef(false);
const detailLoading = shallowRef(false);
const summaryError = shallowRef('');
const detailError = shallowRef('');
const snapshotTime = computed(() => Date.parse(breakdown.value?.checkedAt || '') || Date.now());
const rangeLabel = computed(() => '近 ' + days.value + ' 天');
let summaryController: AbortController | null = null;
let detailController: AbortController | null = null;
let summaryRequestId = 0;
let detailRequestId = 0;
let detailFrameId: number | undefined;

const onlineWindowLabel = computed(() => {
  const seconds = Math.max(0, Number(overview.value!.onlineWindowSeconds || 0));
  if (seconds && seconds < 120) return `${seconds} 秒`;
  const minutes = Number(overview.value!.onlineWindowMinutes || 0);
  if (minutes < 1) return '90 秒';
  return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} 分钟`;
});

const aggregationLagLabel = computed(() => {
  const status = overview.value!.activityAggregation;
  if (status.lastError) return '统计异常';
  if (status.lagSeconds == null || !status.lastRunAt) return '统计同步中';
  const lag = Number(status.lagSeconds);
  if (!Number.isFinite(lag)) return '统计同步中';
  if (lag < 10) return '统计最新';
  if (lag < 60) return `延迟 ${Math.round(lag)}s`;
  return `延迟 ${Math.floor(lag / 60)}m`;
});

const aggregationLagTone = computed(() => {
  const status = overview.value!.activityAggregation;
  if (status.lastError) return 'danger';
  const lag = Number(status.lagSeconds);
  if (status.lagSeconds == null || !status.lastRunAt || !Number.isFinite(lag)) return 'info';
  if (lag < 10) return 'success';
  if (lag < 60) return 'warning';
  return 'danger';
});

function formatDuration(seconds: number) {
  const value = Math.max(0, Number(seconds || 0));
  if (value < 60) return `${value} 秒`;
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  if (hours) return `${hours} 小时 ${minutes} 分`;
  return `${minutes} 分钟`;
}

function relativeTime(value: string) {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '-';
  const seconds = Math.max(0, Math.round((snapshotTime.value - time) / 1000));
  if (seconds < 60) return '刚刚';
  return `${Math.floor(seconds / 60)} 分钟前`;
}


const metrics = computed(() => {
  if (!overview.value) return [];
  const s = overview.value.summary;
  const range = rangeLabel.value;
  return [
    { label: '当前在线', icon: Radio, color: '#028b70', value: s.onlineCount.toLocaleString(), hint: '共 ' + s.totalStudents.toLocaleString() + ' 个有效学生账号' },
    { label: '今日活跃', icon: Activity, color: '#285ce6', value: s.activeToday.toLocaleString(), hint: '今日答题人数' },
    { label: '今日答题', icon: CalendarCheck, color: '#9452c5', value: s.answersToday.toLocaleString(), hint: '今日提交次数' },
    { label: range + '活跃', icon: Users, color: '#2981af', value: s.activeRangeDays.toLocaleString(), hint: '累计答题人数，已去重' },
    { label: range + '答题', icon: ChartNoAxesColumn, color: '#bc7114', value: s.answersRangeDays.toLocaleString(), hint: '累计 ' + formatDuration(s.durationRangeDays) },
    { label: range + '正确率', icon: CircleCheck, color: '#008669', value: s.answersRangeDays ? s.accuracyRangeDays + '%' : '—', hint: '按已提交的答案统计' }
  ];
});
function student(row: { nickname: string; email: string | null }) {
  return { path: '/users', query: { keyword: row.email || row.nickname } };
}
function isAbortError(error: unknown) {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}

function abortActivityRequests(scope: 'summary' | 'detail' | 'all' = 'all') {
  if ((scope === 'summary' || scope === 'all') && summaryController) {
    summaryController.abort();
    summaryController = null;
  }
  if ((scope === 'detail' || scope === 'all') && detailController) {
    detailController.abort();
    detailController = null;
  }
}

function clearScheduledDetailLoad() {
  if (detailFrameId === undefined) return;
  cancelAnimationFrame(detailFrameId);
  detailFrameId = undefined;
}

async function loadSummary(force = false) {
  abortActivityRequests('summary');
  const requestId = ++summaryRequestId;
  const controller = new AbortController();
  summaryController = controller;
  summaryLoading.value = true;
  summaryError.value = '';
  try {
    const forceQuery = force ? '&force=1' : '';
    const summary = await api.get<ActivitySummaryData>(`/admin/activity/summary?days=${days.value}${forceQuery}`, { signal: controller.signal });
    if (requestId !== summaryRequestId || controller.signal.aborted) return;
    overview.value = summary;
  } catch (error) {
    if (controller.signal.aborted || isAbortError(error)) return;
    summaryError.value = error instanceof Error ? error.message : '活跃度统计加载失败';
  } finally {
    if (requestId === summaryRequestId) {
      summaryLoading.value = false;
      if (summaryController === controller) summaryController = null;
    }
  }
}

async function loadDetail(force = false) {
  abortActivityRequests('detail');
  const requestId = ++detailRequestId;
  const controller = new AbortController();
  detailController = controller;
  detailLoading.value = true;
  detailError.value = '';
  try {
    const forceQuery = force ? '&force=1' : '';
    const detail = await api.get<ActivityDetailData>(`/admin/activity/detail?days=${days.value}${forceQuery}`, { signal: controller.signal });
    if (requestId !== detailRequestId || controller.signal.aborted) return;
    breakdown.value = detail;
  } catch (error) {
    if (controller.signal.aborted || isAbortError(error)) return;
    detailError.value = error instanceof Error ? error.message : '活跃用户加载失败';
  } finally {
    if (requestId === detailRequestId) {
      detailLoading.value = false;
      if (detailController === controller) detailController = null;
    }
  }
}

function loadActivity() {
  abortActivityRequests();
  clearScheduledDetailLoad();
  if (overview.value?.rangeDays !== days.value) {
    overview.value = undefined;
    breakdown.value = undefined;
  }
  detailLoading.value = true;
  detailError.value = '';
  void loadSummary(true);
  detailFrameId = requestAnimationFrame(() => {
    detailFrameId = undefined;
    void loadDetail(true);
  });
}


onMounted(loadActivity);
onBeforeUnmount(() => {
  clearScheduledDetailLoad();
  abortActivityRequests();
});
</script>

<template>
  <section class="admin-page activity-page">
    <PageHeader title="活跃度监控">
      <span v-if="overview && !summaryError" class="sync" :class="aggregationLagTone">
        {{ aggregationLagLabel }}，{{ new Date(overview.checkedAt).toLocaleTimeString('zh-CN', {hour12:false}) }} 更新
      </span>
      <div class="period" role="group" aria-label="统计周期">
        <label v-for="n in [7,14,30]" :key="n">
          <input v-model="days" type="radio" name="period" :value="n" @change="loadActivity"/>
          <span>近 {{ n }} 天</span>
        </label>
      </div>
      <button type="button" class="admin-btn" :disabled="summaryLoading || detailLoading" @click="loadActivity">
        <RefreshCw :size="15"/>刷新
      </button>
    </PageHeader>
    <div v-if="summaryError || detailError" class="issue" role="alert">
      {{ [summaryError, detailError].filter(Boolean).join('，') }}
      <button class="admin-btn" @click="loadActivity">重新加载</button>
    </div>
    <div v-if="overview && !summaryError" :aria-busy="summaryLoading"><MetricStrip :metrics="metrics"/></div>
    <div v-else-if="summaryLoading" class="pending" role="status">正在统计活跃度…</div>
    <div class="activity-grid">
      <ActivityTrend v-if="overview && !summaryError" v-model:tabular="tabular" :trend="overview.trend" />
      <p v-else class="pending">{{ summaryError ? '趋势数据暂不可用' : '正在加载趋势…' }}</p>
      <section class="online" :aria-busy="detailLoading">
        <header><h2>当前在线</h2><span v-if="overview && !summaryError">最近 {{ onlineWindowLabel }}内</span></header>
        <div v-if="!detailError && breakdown?.onlineUsers.length" class="online-list">
          <small v-if="overview && !summaryError && overview.summary.onlineCount > 50">仅显示最近在线的 50 人</small>
          <RouterLink v-for="user in breakdown.onlineUsers" :key="user.id" :to="student(user)">
            <b>{{ user.nickname.slice(0,1) }}</b>
            <div><strong>{{ user.nickname }}</strong><small :title="user.email || ''">{{ user.email || '未绑定邮箱' }}</small></div>
            <time :title="new Date(user.lastSeenAt).toLocaleString('zh-CN')">{{ relativeTime(user.lastSeenAt) }}</time>
          </RouterLink>
        </div>
        <p v-else class="pending">{{ detailError ? '在线名单加载失败' : detailLoading ? '正在获取名单…' : '当前暂无在线用户' }}</p>
      </section>
    </div>

    <section class="leaders" :aria-busy="detailLoading">
      <header><h2>活跃用户排行</h2><span>{{ rangeLabel }}按答题次数排名，最多显示 10 人</span></header>
      <table v-if="!detailError && breakdown?.topActiveUsers.length">
        <thead><tr><th>排名</th><th>用户</th><th>答题次数</th><th>正确率</th><th>答题时长</th><th></th></tr></thead>
        <tbody>
          <tr v-for="(row,i) in breakdown.topActiveUsers" :key="row.id">
            <td>{{ i+1 }}</td>
            <td><RouterLink :to="student(row)"><strong>{{ row.nickname }}</strong><small>{{ row.email || '未绑定邮箱' }}</small></RouterLink></td>
            <td>{{ row.answerCount.toLocaleString() }}</td>
            <td><div class="accuracy"><i><u :style="{ width: row.accuracy + '%' }"/></i>{{ row.accuracy }}%</div></td>
            <td>{{ formatDuration(row.durationSeconds) }}</td>
            <td><RouterLink :to="student(row)" class="profile">查看用户<ChevronRight :size="14"/></RouterLink></td>
          </tr>
        </tbody>
      </table>
      <p v-else class="pending">{{ detailError ? '排行加载失败' : detailLoading ? '正在加载排行…' : rangeLabel + '暂无答题记录' }}</p>
    </section>
  </section>
</template>

<style scoped>
.activity-page { --chart-height: clamp(214px,28vh,315px); }
.period, .sync, .issue, header, .online-list a, .accuracy, .profile { display: flex; align-items: center; gap: 10px; }
.sync, header span { color: var(--muted); font-size: 12.5px; }
.sync { margin-right: 8px; gap: 7px; }
.sync::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #92a2b6; }
.sync.success::before { background: #17ae84; }
.sync.warning::before { background: #daa01e; }
.sync.danger::before { background: var(--danger); }
.sync.danger, .issue { color: var(--danger); }
.period { background: #eff3f9; padding: 3px; border-radius: 8px; gap: 2px; }
.period label { position: relative; cursor: pointer; }
.period span { display: block; padding: 0 12px; color: #536581; font-size: 13px; border-radius: 6px; line-height: 30px; }
input { position: absolute; opacity: 0; width: 1px; }
input:focus-visible + span { outline: 2px solid var(--blue); }
input:checked + span { background: white; color: var(--blue); box-shadow: 0 1px 3px #20395f1c; font-weight: 550; }
.activity-grid { display: grid; grid-template-columns: minmax(0,1fr) 30%; gap: 3%; margin: 24px 0; }
h2 { margin: 0; font-size: 18px; font-weight: 620; }
header { min-height: 31px; }
.online { min-width: 0; border-left: 1px solid var(--line); padding-left: clamp(20px,2.5vw,48px); }
.online header { justify-content: space-between; }
.online-list { margin-top: 8px; max-height: var(--chart-height); overflow: auto; scrollbar-width: thin; }
a { color: inherit; text-decoration: none; }
a:hover { color: var(--blue); }
.online-list a { padding: 12px 0; border-bottom: 1px solid var(--line); }
.online-list b { flex: none; display: grid; place-items: center; background: #e3f7ef; color: #087755; font-weight: 600; height: 35px; width: 35px; border-radius: 50%; position: relative; }
.online-list b::after { content:''; position: absolute; bottom: 0; right: 0; background: #12ad83; border-radius: 50%; border: 2px solid white; width: 8px; height: 8px; }
.online-list div { min-width: 0; }
strong, small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 530; }
small, time { font-weight: 400; font-size: 12.5px; color: var(--muted); }
time { margin-left: auto; flex-shrink: 0; }
.leaders { border-top: 1px solid var(--line); padding-top: 20px; }
.leaders header { gap: 17px; margin-bottom: 15px; }
table { border-spacing: 0; width: 100%; table-layout: fixed; }
td, th { text-align: left; padding: 10px; color: #354766; border-bottom: 1px solid var(--line); }
th { background: var(--subtle); color: #596c87; font-weight: 530; font-size: 13px; border: 0; }
th:first-child { border-radius: 8px 0 0 8px; }
th:last-child { border-radius: 0 8px 8px 0; width: 114px; }
:is(td, th):first-child { width: 9%; text-align: center; }
th:nth-child(2) { width: 27%; }
th:nth-child(4) { width: 21%; }
tr:hover td { background: var(--subtle); }
.profile { color: var(--blue); font-size: 13px; gap: 5px; justify-content: flex-end; }
.accuracy i { display:block; height: 6px; width: 60%; max-width: 150px; border-radius: 4px; background: #e9eef6; }
.accuracy u { display: block; height: 100%; background: #18aa89; border-radius: inherit; }
.pending { color: var(--muted); padding: 48px 0; text-align: center; }
.online .pending { padding-top: 24%; }
.issue { margin: 10px 0; }
[aria-busy=true] { opacity: .6; }
</style>
