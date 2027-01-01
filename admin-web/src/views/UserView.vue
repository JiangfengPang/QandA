<script setup lang="ts">
import { computed, reactive, shallowRef, useTemplateRef, watch } from 'vue';
import { RefreshCw, RotateCcw, Search } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElDatePicker } from 'element-plus/es/components/date-picker/index';
import { ElInput } from 'element-plus/es/components/input/index';
import { ElOption, ElSelect } from 'element-plus/es/components/select/index';
import { selectDefaults } from '../components/admin/selectDefaults';
import { useRouter } from 'vue-router';
import PageHeader from '../components/admin/PageHeader.vue';
import AccountPager from '../components/accounts/AccountPager.vue';
import AccountState from '../components/accounts/AccountState.vue';
import StudentTable from '../components/accounts/StudentTable.vue';
import StudentDetails from '../components/accounts/StudentDetails.vue';
import { studentFilters, userParams } from '../components/accounts/accounts';
import { useAccounts } from '../components/accounts/useAccounts';
import { useAccountActions } from '../components/accounts/useAccountActions';
import '../components/accounts/accounts.css';

const filters = reactive(studentFilters());
const { page, size, search, applySearch, result, busy, error, reload, filtered } =
  useAccounts('users', useRouter(), () => userParams(filters));
const { updating, toggle, toggleTutor, resetNickname, batch } = useAccountActions(reload, () => busy.value);
const locked = computed(() => busy.value || updating.value);
const chosen = shallowRef<string[]>([]);
const current = shallowRef('');
const toolbar = useTemplateRef('toolbar');
const summary = computed(() => result.value?.summary);
const metrics = computed(() => [
  { label: '已启用', value: summary.value?.activeCount },
  { label: '已停用', value: summary.value?.inactiveCount },
  { label: '今日活跃', value: summary.value?.activeToday },
  { label: '近 7 天活跃', value: summary.value?.activeSevenDays },
  { label: '30 天未活跃', value: summary.value?.inactiveThirtyDays },
  { label: '昵称不合规', value: summary.value?.nicknameViolationCount, alert: true }
]);

watch(result, () => { chosen.value = []; });
watch([page, size], () => toolbar.value?.scrollIntoView({ block: 'nearest' }));

function reset() {
  search.value = '';
  applySearch();
  Object.assign(filters, studentFilters());
}
</script>

<template>
  <section class="admin-page accounts-page">
    <PageHeader title="答题用户" :count="result?.meta.total">
      <ElButton :disabled="locked" :loading="busy" @click="reload">
        <span class="account-controls"><RefreshCw v-if="!busy" :size="15" />刷新</span>
      </ElButton>
    </PageHeader>
    <dl v-if="!error" class="metrics" :class="{ faded: busy }" :aria-label="filtered ? '筛选结果统计' : '用户统计'">
      <div v-for="metric in metrics" :key="metric.label">
        <dt>{{ metric.label }}</dt>
        <dd :class="{ alert: metric.alert && metric.value }">{{ metric.value?.toLocaleString('zh-CN') ?? '—' }}</dd>
      </div>
    </dl>
    <div ref="toolbar" class="account-toolbar">
      <ElInput v-model="search" class="search" clearable :prefix-icon="Search" :disabled="updating"
        aria-label="搜索答题用户" placeholder="搜索昵称或 QQ 邮箱" @keyup.enter="applySearch" />
      <ElSelect v-model="filters.status" :disabled="updating" class="status-select" aria-label="账号状态"
        placeholder="全部状态" v-bind="selectDefaults">
        <ElOption label="全部状态" value="" />
        <ElOption label="已启用" value="active" />
        <ElOption label="已停用" value="inactive" />
      </ElSelect>
      <ElSelect v-model="filters.nicknameStatus" :disabled="updating" class="nickname-select" aria-label="昵称状态"
        placeholder="全部昵称" v-bind="selectDefaults">
        <ElOption label="全部昵称" value="" />
        <ElOption label="正常昵称" value="normal" />
        <ElOption label="昵称不合规" value="violation" />
      </ElSelect>
      <ElSelect v-model="filters.recentActive" :disabled="updating" class="activity-select" aria-label="最近活跃"
        placeholder="全部活跃度" v-bind="selectDefaults">
        <ElOption label="全部活跃度" value="" />
        <ElOption label="今日活跃" value="today" />
        <ElOption label="近 7 天活跃" value="7d" />
        <ElOption label="近 30 天活跃" value="30d" />
        <ElOption label="30 天未活跃" value="inactive30" />
        <ElOption label="从未活跃" value="never" />
      </ElSelect>
      <ElDatePicker v-model="filters.dates" :disabled="updating" type="daterange" value-format="YYYY-MM-DD"
        placement="bottom-end" :fallback-placements="['top-end']"
        start-placeholder="注册开始" end-placeholder="注册结束" range-separator="至" aria-label="注册时间范围" />
      <ElButton class="reset" :disabled="!filtered || updating" aria-label="重置筛选" title="重置筛选" @click="reset">
        <RotateCcw :size="15" /><span>重置</span>
      </ElButton>
    </div>

    <div class="account-results" :aria-busy="busy" :inert="locked">
      <StudentTable v-model:chosen="chosen" :rows="result?.rows ?? []" :busy="locked" :multiple-pages="(result?.meta.pages || 0) > 1"
        @detail="current = $event.id" @toggle="toggle" @tutor="toggleTutor" @reset="resetNickname" @batch="batch" />
    </div>
    <AccountState v-if="!result?.rows.length" :error="error" :busy="busy" :filtered="filtered" name="答题用户"
      @reset="reset" @retry="reload" />
    <AccountPager v-else v-model:page="page" v-model:size="size" :total="result.meta.total" :disabled="locked" />
    <StudentDetails v-model="current" />
  </section>
</template>

<style scoped>
.metrics {
  margin: 0 0 22px;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  padding-block: 4px 22px;
  border-bottom: 1px solid var(--line);
}
.metrics.faded { opacity: .55; }
.metrics > div { padding: 2px 0 2px 2.4cqw; border-left: 1px solid var(--line); }
.metrics > div:first-child { padding-left: 0; border: none; }
.metrics dt { font-size: 13px; color: var(--muted); }
.metrics dd { margin: 7px 0 0; line-height: 1.15; color: var(--ink); font-size: 25px; font-weight: 650; }
.metrics .alert { color: var(--danger); }
.account-toolbar .search { flex: 1; min-width: 170px; }
.status-select { width: 118px; }
.nickname-select { width: 127px; }
.activity-select { width: 142px; }
.account-toolbar :deep(.el-date-editor.el-range-editor) { width: 265px; flex: none; }
.reset span { margin-left: 6px; }
@container (max-width: 1040px) {
  .accounts-page .account-toolbar { gap: 7px; }
  .status-select { width: 110px; }
  .activity-select { width: 137px; }
  .account-toolbar :deep(.el-date-editor.el-range-editor) { width: 238px; }
  .reset span { display: none; }
  .reset { padding-inline: 10px; }
}
@container (max-width: 870px) {
  .accounts-page .account-toolbar { flex-wrap: wrap; }
}
</style>
