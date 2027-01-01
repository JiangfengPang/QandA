<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Sparkles, ArrowDown, ArrowUp, ArrowUpDown, CirclePause, CirclePlay, RotateCcw, X } from '@lucide/vue';
import { ElDropdownItem } from 'element-plus/es/components/dropdown/index';
import RowMenu from '../admin/RowMenu.vue';
import { formatDateTime } from '../../utils/date';
import { relativeTime, sortStudents, type AccountAction, type SortBy, type StudentRow } from './accounts';
import AccountIdentity from './AccountIdentity.vue';

const props = defineProps<{ rows: StudentRow[]; busy: boolean; multiplePages: boolean }>();
const emit = defineEmits<{
  detail: [student: StudentRow];
  reset: [student: StudentRow];
  toggle: [student: StudentRow];
  tutor: [student: StudentRow];
  batch: [action: AccountAction, selected: StudentRow[]];
}>();
const columns: { key: SortBy; label: string }[] = [
  { key: 'answerCount', label: '答题次数' }, { key: 'accuracy', label: '正确率' },
  { key: 'wrongCount', label: '错题' }, { key: 'favoriteCount', label: '收藏' },
  { key: 'lastActiveAt', label: '最近活跃' }, { key: 'createdAt', label: '注册时间' }
];
const sortBy = shallowRef<SortBy | ''>('');
const ascending = shallowRef(false);
const ordered = computed(() => sortStudents(props.rows, sortBy.value, ascending.value));
const chosen = defineModel<string[]>('chosen', { required: true });
const selected = computed(() => props.rows.filter(row => chosen.value.includes(row.id)));
const all = computed(() => !!props.rows.length && selected.value.length === props.rows.length);
const canEnable = computed(() => selected.value.some(row => !row.isActive));
const canDisable = computed(() => selected.value.some(row => row.isActive));

function changeSort(by: SortBy) {
  if (sortBy.value !== by) {
    ascending.value = false;
    sortBy.value = by;
  } else if (ascending.value) {
    sortBy.value = '';
  } else {
    ascending.value = true;
  }
}
</script>

<template>
  <div v-if="selected.length" class="bulk-actions">
    <strong>已选择 {{ selected.length }} 人</strong>
    <button :disabled="!canEnable || busy" @click="emit('batch', 'enable', selected)">批量启用</button>
    <button :disabled="!canDisable || busy" @click="emit('batch', 'disable', selected)">批量停用</button>
    <button :disabled="busy" @click="emit('batch', 'resetNickname', selected)">批量重置昵称</button>
    <button class="cancel" aria-label="取消选择" title="取消选择" :disabled="busy" @click="chosen = []">
      <X :size="16" />
    </button>
  </div>
  <table class="account-table students" aria-label="答题用户列表">
    <colgroup>
      <col class="check" /><col /><col class="status" />
      <col class="number" /><col class="accuracy" /><col class="short" /><col class="short" />
      <col class="date" /><col class="date" /><col class="actions" />
    </colgroup>
    <thead>
      <tr>
        <th scope="col" class="check">
          <input type="checkbox" aria-label="选择本页所有用户" :checked="all" :disabled="!rows.length || busy"
            :indeterminate="!!selected.length && !all" @change="chosen = all ? [] : rows.map(row => row.id)" />
        </th>
        <th scope="col">昵称与邮箱</th>
        <th scope="col">账号状态</th>
        <th v-for="col in columns" :key="col.key" scope="col"
          :aria-sort="sortBy === col.key ? (ascending ? 'ascending' : 'descending') : undefined">
          <button class="sort" :title="'按' + col.label + '对当前页排序'" @click="changeSort(col.key)">
            {{ col.label }}
            <component :is="sortBy !== col.key ? ArrowUpDown : ascending ? ArrowUp : ArrowDown" :size="13" />
          </button>
        </th>
        <th scope="col">操作</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in ordered" :key="row.id" :class="{ picked: chosen.includes(row.id) }">
        <td class="check"><input v-model="chosen" type="checkbox" :value="row.id" :aria-label="'选择' + row.nickname" /></td>
        <td>
          <AccountIdentity :account="row" interactive @open="emit('detail', row)" />
        </td>
        <td>
          <span class="account-status" :class="{ active: row.isActive }">
            {{ row.isActive ? '已启用' : '已停用' }}
          </span>
          <span v-if="row.aiTutorEnabled" class="tutor-status">AI 已授权</span>
        </td>
        <td>{{ row.answerCount.toLocaleString('zh-CN') }}</td>
        <td>
          <span v-if="row.answerCount" class="completion" :title="'答对 ' + row.correctCount + ' 次'">
            <i><i :style="{ width: row.accuracy + '%' }" /></i>{{ row.accuracy }}%
          </span>
          <span v-else class="account-date" title="尚未答题">—</span>
        </td>
        <td>{{ row.wrongCount.toLocaleString('zh-CN') }}</td>
        <td>{{ row.favoriteCount.toLocaleString('zh-CN') }}</td>
        <td class="account-date" :title="formatDateTime(row.lastActiveAt)">{{ relativeTime(row.lastActiveAt) }}</td>
        <td class="account-date" :title="formatDateTime(row.createdAt)">{{ formatDateTime(row.createdAt).slice(0, 10) }}</td>
        <td>
          <div class="row-actions">
            <button class="account-link" @click="emit('detail', row)">查看详情</button>
            <RowMenu :label="row.nickname + '的更多操作'" :disabled="busy">
              <ElDropdownItem :disabled="busy" @click="emit('tutor', row)">
                <Sparkles :size="15" />{{ row.aiTutorEnabled ? '撤销 AI 讲题' : '授权 AI 讲题' }}
              </ElDropdownItem>
              <ElDropdownItem :disabled="busy" @click="emit('reset', row)">
                <RotateCcw :size="15" />重置昵称
              </ElDropdownItem>
              <ElDropdownItem :disabled="busy" @click="emit('toggle', row)">
                <span class="account-controls" :style="{ color: row.isActive ? 'var(--danger)' : 'var(--green)' }">
                  <component :is="row.isActive ? CirclePause : CirclePlay" :size="15" />
                  {{ row.isActive ? '停用账号' : '启用账号' }}
                </span>
              </ElDropdownItem>
            </RowMenu>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
  <div v-if="sortBy && multiplePages && rows.length" class="sort-info">
    仅对本页排序
    <button class="account-link" @click="sortBy = ''">恢复默认顺序</button>
  </div>
</template>

<style scoped>
.tutor-status { display: block; font-size: 12px; color: var(--blue); margin-top: 3px; }
.check { width: 3.7%; text-align: center; }
.status { width: 9%; }
.number { width: 9.5%; }
.accuracy { width: 12%; }
.short { width: 7%; }
.date { width: 10.5%; }
.actions { width: 10.5%; }
.students th { text-align: left; }
.bulk-actions + .students th { top: 46px; }
.students .check { padding-inline: 0; text-align: center; }
.check input {
  display: block;
  width: 15px;
  height: 15px;
  margin: auto;
  accent-color: var(--blue);
  cursor: pointer;
}
.students td:nth-child(4), .students td:nth-child(6), .students td:nth-child(7) {
  font-weight: 500;
  color: var(--ink);
}
.completion {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.completion i {
  display: block;
  border-radius: 8px;
  height: 5px;
  background: #e9eef5;
  width: clamp(38px, 6cqw, 84px);
}
.completion i i { background: #4274ed; }
.bulk-actions, .bulk-actions button, .sort, .row-actions, .sort-info {
  display: flex;
  align-items: center;
}
.sort, .bulk-actions button {
  appearance: none;
  background: transparent;
  border: 0;
  cursor: pointer;
  padding: 0;
  font: inherit;
  color: inherit;
}
.sort { gap: 4px; }
.sort svg { color: #8e9cb2; }
.sort:hover, .sort:hover svg, th[aria-sort] .sort, th[aria-sort] svg { color: var(--blue); }
.sort-info { gap: 9px; font-size: 13px; color: var(--muted); margin-top: 10px; }
.row-actions { gap: 7px; justify-content: flex-end; }
.bulk-actions {
  position: sticky;
  z-index: 2;
  top: 0;
  gap: 8px;
  padding: 7px 10px 7px 16px;
  border-radius: 8px;
  background: var(--soft);
  color: var(--blue);
  margin-bottom: 10px;
  font-size: 13px;
}
.bulk-actions strong { border-right: 1px solid #c8d9fa; padding-right: 16px; }
.bulk-actions button { padding: 6px 10px; border-radius: 6px; }
.bulk-actions button:enabled:hover { background: #dae7ff; }
.bulk-actions button:disabled { color: var(--muted); opacity: .65; cursor: not-allowed; }
.bulk-actions .cancel { margin-left: auto; }
@container (max-width: 1060px) {
  .check { width: 32px; }
  .number { width: 87px; }
  .status { width: 78px; }
  .date { width: 96px; }
  .short { width: 60px; }
  .actions { width: 106px; }
  .accuracy { width: 104px; }
  .students td, .students th { padding-inline: 5px; }
  .students td:last-child { padding-right: 10px; }
  .completion i { width: 40px; }
}
</style>
