<script setup lang="ts">
import { computed } from 'vue';
import { CircleCheck, CircleX, Copy, ListFilter } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElDrawer } from 'element-plus/es/components/drawer/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { formatDateTime } from '../../utils/date';
import type { AuditRow } from './useAuditLogs';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ row: AuditRow; label: string; title: string; canFilter: boolean }>();
defineEmits<{ filter: [action: string] }>();

const targets: Record<string, string> = {
  student: '答题用户', 'student-batch': '批量用户', admin: '管理员', bank: '题库', subject: '科目',
  question: '题目', 'question-bank': '题库', 'markdown-image': '文档图片'
};
const actionDetails = computed(() => [
  { name: '管理员', value: props.row.admin.nickname || props.row.admin.username },
  { name: '登录账号', value: props.row.admin.username },
  { name: '操作时间', value: formatDateTime(props.row.createdAt) },
  { name: '操作类型', value: props.label },
  { name: '目标类型', value: props.row.targetType && (targets[props.row.targetType] || props.row.targetType) },
  { name: '目标 ID', value: props.row.targetId, copy: true }
]);
const requestDetails = computed(() => [
  { name: '请求方法', value: props.row.method },
  { name: '请求路径', value: props.row.path, copy: true },
  { name: '来源 IP', value: props.row.ipAddress || '—' },
  { name: '状态码', value: String(props.row.statusCode) },
  { name: '请求耗时', value: props.row.durationMs + ' ms' },
  { name: '日志 ID', value: props.row.id, copy: true }
]);
const sections = computed(() => [
  { title: '操作信息', items: actionDetails.value.filter(item => item.value) },
  { title: '请求信息', items: requestDetails.value }
]);
const failed = computed(() => props.row.statusCode >= 400);

async function copy(name: string, value: string) {
  try {
    await navigator.clipboard.writeText(value);
    ElMessage.success('已复制' + name);
  } catch {
    ElMessage.warning('请选中文字后手动复制');
  }
}
</script>

<template>
  <ElDrawer v-model="open" title="日志详情" size="480px" append-to-body destroy-on-close>
    <div class="audit-summary" :class="{ failed }">
      <component :is="failed ? CircleX : CircleCheck" :size="20" />
      <strong>{{ title }}</strong>
      <span>{{ failed ? '失败' : '成功' }}</span>
    </div>
    <section class="audit-section" v-for="section in sections" :key="section.title">
      <h3>{{ section.title }}</h3>
      <dl>
        <div v-for="item in section.items" :key="item.name">
          <dt>{{ item.name }}</dt>
          <dd>
            <span>{{ item.value }}</span>
            <button v-if="item.copy && item.value" :aria-label="'复制' + item.name" :title="'复制' + item.name"
              type="button" @click="copy(item.name, item.value)">
              <Copy :size="15" />
            </button>
          </dd>
        </div>
      </dl>
    </section>
    <template #footer>
      <ElButton @click="open = false">关闭</ElButton>
      <ElButton v-if="canFilter" type="primary" @click="$emit('filter', row.action)">
        <ListFilter :size="16" />筛选同类操作
      </ElButton>
    </template>
  </ElDrawer>
</template>

<style scoped>
.audit-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 15px 16px;
  color: var(--green);
  background: #edf9f4;
  border-radius: 9px;
  font-size: 14px;
}
.audit-summary.failed { color: var(--danger); background: #fff1ef; }
.audit-summary strong { flex: 1; color: var(--ink); line-height: 1.5; overflow-wrap: anywhere; }
.audit-section { padding: 24px 0; }
.audit-section + .audit-section { border-top: 1px solid var(--line); }
.audit-section h3 { font-size: 16px; margin: 0 0 14px; color: var(--ink); }
.audit-section dl {
  display: grid;
  gap: 12px;
  font-size: 14px;
  line-height: 1.65;
  margin: 0;
}
.audit-section dl > div { display: grid; grid-template-columns: 98px 1fr; }
.audit-section dt { color: var(--muted); }
.audit-section dd {
  margin: 0;
  color: var(--ink);
  display: flex;
  justify-content: space-between;
  gap: 8px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.audit-section button {
  display: grid;
  place-items: center;
  color: var(--muted);
  padding: 0;
  background: none;
  border: none;
  border-radius: 5px;
  cursor: pointer;
  flex: none;
  width: 25px;
  height: 25px;
}
.audit-section button:hover { color: var(--blue); background: var(--soft); }
</style>
