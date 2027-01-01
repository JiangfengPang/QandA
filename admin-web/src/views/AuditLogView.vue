<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue';
import {
  ArrowRightLeft, ChevronRight, CirclePlus, FilePenLine, ImageUp, Import, KeyRound, LogIn, LogOut,
  RefreshCw, RotateCcw, ScrollText, Search, Trash2, UserRoundPen
} from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElDatePicker } from 'element-plus/es/components/date-picker/index';
import { ElInput } from 'element-plus/es/components/input/index';
import { ElPagination } from 'element-plus/es/components/pagination/index';
import { ElOption, ElSelect } from 'element-plus/es/components/select/index';
import { selectDefaults } from '../components/admin/selectDefaults';
import { ElTable, ElTableColumn } from 'element-plus/es/components/table/index';
import PageHeader from '../components/admin/PageHeader.vue';
import AuditDetails from '../components/system/AuditDetails.vue';
import { useAuditLogs, type AuditRow } from '../components/system/useAuditLogs';
import { formatDateTime } from '../utils/date';

const { keyword, action, dateRange, page, pageSize, result, loading, error, filtered, refresh, reset } = useAuditLogs();
const selected = shallowRef<AuditRow>();
const drawerVisible = shallowRef(false);
const toolbar = useTemplateRef('toolbar');
watch([page, pageSize], () => toolbar.value?.scrollIntoView({ block: 'nearest' }));
const actionNames = computed(() => new Map(result.value?.actionOptions.map(item => [item.value, item.label])));
const records = computed(() => result.value?.rows.map(row => ({
  ...row,
  time: formatDateTime(row.createdAt),
  title: operationSummary(row)
})) || []);

const icons: Record<string, typeof LogIn> = {
  LOGIN: LogIn, LOGOUT: LogOut, CHANGE_PASSWORD: KeyRound, IMPORT_QUESTIONS: Import,
  UPLOAD_MARKDOWN_IMAGE: ImageUp, UPDATE_ADMIN: UserRoundPen, UPDATE_STUDENT: UserRoundPen, ADMIN_WRITE: ArrowRightLeft
};

function actionIcon(action: string) {
  if (action.startsWith('CREATE_')) return CirclePlus;
  if (action.startsWith('DELETE_')) return Trash2;
  return icons[action] ?? FilePenLine;
}

function operationSummary(row: AuditRow) {
  return row.title || row.summary || actionNames.value.get(row.action) || row.action;
}

const shortcuts = [1, 7, 30].map(days => ({
  text: days === 1 ? '今天' : '近 ' + days + ' 天',
  value: () => {
    const today = new Date(formatDateTime(Date.now()).slice(0, 10) + 'T00:00:00');
    const start = new Date(today);
    start.setDate(today.getDate() - days + 1);
    return [start, today];
  }
}));

function inspect(row: AuditRow) {
  if (loading.value) return;
  selected.value = row;
  drawerVisible.value = true;
}

function filterByAction(value: string) {
  drawerVisible.value = false;
  action.value = value;
}
</script>

<template>
  <section class="admin-page">
    <PageHeader title="操作日志" :count="error ? undefined : result?.meta.total">
      <ElButton :loading="loading" @click="refresh">
        <RefreshCw v-if="!loading" :size="16" />刷新
      </ElButton>
    </PageHeader>
    <div ref="toolbar" class="audit-filters" role="search" aria-label="筛选操作日志">
      <ElInput v-model="keyword" clearable class="audit-search" aria-label="搜索操作日志"
        placeholder="管理员、操作内容或目标 ID" @keyup.enter="refresh">
        <template #prefix><Search :size="16" /></template>
      </ElInput>
      <ElSelect v-model="action" v-bind="selectDefaults" filterable class="audit-type" aria-label="操作类型" placeholder="全部操作类型">
        <ElOption label="全部操作类型" value="" />
        <ElOption v-for="item in result?.actionOptions" :key="item.value" :label="item.label" :value="item.value" />
      </ElSelect>
      <ElDatePicker v-model="dateRange" type="daterange" range-separator="至" :shortcuts="shortcuts"
        placement="bottom-end" :fallback-placements="['top-end']"
        start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" unlink-panels />
      <ElButton :disabled="!filtered" @click="reset"><RotateCcw :size="15" />重置</ElButton>
    </div>

    <div v-if="error" class="audit-empty" role="alert">
      <ScrollText :size="28" />{{ error }}
      <ElButton @click="refresh">重新加载</ElButton>
    </div>
    <template v-else>
      <ElTable v-loading="loading" class="audit-table" :data="records" row-key="id" @row-click="inspect">
        <ElTableColumn label="操作内容" min-width="220">
          <template #default="{ row }">
            <div class="audit-operation">
              <i :class="{ remove: row.action.startsWith('DELETE_'), create: row.action.startsWith('CREATE_') }">
                <component :is="actionIcon(row.action)" :size="16" aria-hidden="true" />
              </i>
              <div class="audit-description">
                <strong :title="row.title">{{ row.title }}</strong>
                <small :title="row.method + ' ' + row.path">{{ row.method }} {{ row.path }}</small>
              </div>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="管理员" min-width="122">
          <template #default="{ row }">
            <div class="audit-description">
              <strong :title="row.admin.nickname">{{ row.admin.nickname || row.admin.username }}</strong>
              <small v-if="row.admin.nickname && row.admin.nickname !== row.admin.username" :title="row.admin.username">
                {{ row.admin.username }}
              </small>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作时间" prop="time" min-width="172" />
        <ElTableColumn label="来源 IP" min-width="134" show-overflow-tooltip>
          <template #default="{ row }">{{ row.ipAddress || '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="结果" width="86">
          <template #default="{ row }">
            <span class="audit-result" :class="{ failed: row.statusCode >= 400 }">
              {{ row.statusCode < 400 ? '成功' : '失败' }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="耗时" width="98" align="right">
          <template #default="{ row }">{{ row.durationMs.toLocaleString() }} ms</template>
        </ElTableColumn>
        <ElTableColumn width="65" align="right">
          <template #default="{ row }">
            <button class="audit-open" type="button" :aria-label="'查看日志详情 ' + row.title" title="查看日志详情"
              :disabled="loading" @click.stop="inspect(row as AuditRow)"><ChevronRight :size="17" /></button>
          </template>
        </ElTableColumn>
        <template #empty>
          <div v-if="!loading" class="audit-empty" role="status">
            <ScrollText :size="28" />
            {{ filtered ? '没有符合条件的记录' : '暂无操作日志' }}
            <ElButton v-if="filtered" @click="reset">清空筛选</ElButton>
          </div>
        </template>
      </ElTable>
      <footer v-if="result?.meta.total" class="audit-pagination">
        <span>共 {{ result.meta.total.toLocaleString('zh-CN') }} 条记录</span>
        <ElPagination v-model:current-page="page" v-model:page-size="pageSize" layout="sizes, prev, pager, next"
          :page-sizes="[10, 20, 50, 100]" :total="result.meta.total" :disabled="loading" />
      </footer>
    </template>
    <AuditDetails v-if="selected" v-model="drawerVisible" :row="selected"
      :label="actionNames.get(selected.action) || selected.action" :title="operationSummary(selected)"
      :can-filter="action !== selected.action && actionNames.has(selected.action)" @filter="filterByAction" />
  </section>
</template>

<style scoped>
.audit-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.audit-filters .audit-search { width: clamp(258px, 24vw, 360px); }
.audit-filters .audit-type { width: 171px; }
.audit-filters :deep(.el-range-editor.el-input__wrapper) { flex: 0 0 284px; width: 284px; }
.audit-table { font-variant-numeric: tabular-nums; overflow: clip; }
.audit-table :deep(.el-table__header-wrapper) { position: sticky; top: 0; z-index: 3; }
.audit-table :deep(.el-table__row) { cursor: pointer; }
.audit-operation {
  display: flex;
  gap: 12px;
  align-items: center;
}
.audit-operation i {
  display: grid;
  place-items: center;
  flex: 0 0 32px;
  height: 32px;
  color: var(--blue);
  background: var(--soft);
  border-radius: 9px;
}
.audit-operation .remove { color: var(--danger); background: #fff0f0; }
.audit-operation .create { color: var(--green); background: #e5f7f0; }
.audit-description { min-width: 0; line-height: 1.45; }
.audit-description > * {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.audit-description strong { color: var(--ink); font-weight: 550; }
.audit-description small { margin-top: 2px; font-size: 12px; color: var(--muted); }
.audit-result { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--green); }
.audit-result::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.audit-result.failed { color: var(--danger); }
.audit-open {
  width: 30px;
  height: 30px;
  display: inline-grid;
  place-items: center;
  border: none;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  border-radius: 6px;
}
.audit-open:hover, .audit-open:focus-visible { color: var(--blue); background: var(--soft); }
.audit-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 280px;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.5;
}
.audit-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
  font-size: 13px;
  color: var(--muted);
}
</style>
