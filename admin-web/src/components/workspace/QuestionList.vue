<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { ChevronDown, ChevronLeft, ChevronRight, FileQuestion, Pencil, Search, Trash2, X } from '@lucide/vue';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElOption, ElSelect } from 'element-plus/es/components/select/index';
import { selectDefaults } from '../admin/selectDefaults';
import { api } from '../../api/request';
import { documentBody, questionLabel, type QuestionRow } from './types';
import { useQuestions, questionTitle, answerText } from './useQuestions';

const QuestionDetail = defineAsyncComponent(() => import('./QuestionDetail.vue'));
const props = defineProps<{ bankId?: string; revision: number; initialKeyword?: string; initialType?: string }>();
const emit = defineEmits<{
  edit: [row: QuestionRow];
  select: [subjectId: string, bankId: string];
  changed: [];
  create: [];
}>();
const { search, keyword, type, page, size, result, filters, busy, error, load, clear } = useQuestions(
  props.bankId,
  () => props.revision, props.initialKeyword, props.initialType
);
const list = useTemplateRef('list');
const input = useTemplateRef('input');
const expanded = shallowRef('');
const deleting = shallowRef(false);
const recent = shallowRef('');
const pages = computed(() => Math.max(1, result.value?.meta.pages || 0));
const numbers = computed(() => {
  const start = Math.max(1, Math.min(page.value - 2, pages.value - 4));
  return Array.from({ length: Math.min(5, pages.value) }, (_, i) => start + i);
});
watch([page, size, type, keyword], () => {
  expanded.value = '';
  list.value?.scrollTo({ top: 0 });
});
function toggle(id: string) {
  expanded.value = expanded.value === id ? '' : id;
}
function matches(row: QuestionRow): { title: string[]; excerpt?: string[] } {
  const text = questionTitle(row);
  const term = keyword.value;
  if (!term) return { title: [text] };
  const start = text.toLowerCase().indexOf(term.toLowerCase());
  if (start < 0 && row.type === 'python') {
    const body = documentBody(row);
    const index = body.toLowerCase().indexOf(term.toLowerCase());
    if (index >= 0) {
      const end = index + term.length;
      const before = (index > 24 ? '…' : '') + body.slice(Math.max(0, index - 24), index);
      const after = body.slice(end, end + 42) + (body.length > end + 42 ? '…' : '');
      return { title: [text], excerpt: [before, body.slice(index, end), after] };
    }
  }
  if (start < 0) return { title: [text] };
  const prefix =
    start > 24 && expanded.value !== row.id ? '…' + text.slice(start - 15, start) : text.slice(0, start);
  return { title: [prefix, text.slice(start, start + term.length), text.slice(start + term.length)] };
}
const visibleRows = computed(() => result.value?.rows.map(row => ({ row, ...matches(row) })) ?? []);
let scrollToLast = false;
function revealLast(count: number) {
  clear();
  page.value = Math.max(1, Math.ceil(count / size.value));
  scrollToLast = true;
}
watch(result, async (data) => {
  if (!scrollToLast) return;
  scrollToLast = false;
  recent.value = data?.rows.at(-1)?.id || '';
  await nextTick();
  list.value?.querySelector('.recent')?.scrollIntoView({ block: 'nearest' });
});
async function remove(row: QuestionRow) {
  if (deleting.value) return;
  const stem = questionTitle(row);
  try {
    await ElMessageBox.confirm(
      '将从「' + row.bank.name + '」永久删除“' + stem.slice(0, 70) + (stem.length > 70 ? '…' : '') + '”。',
      row.type === 'reading' ? '删除这道阅读小题？' : row.type === 'python' ? '删除文档？' : '删除题目？',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger'
      }
    );
  } catch {
    return;
  }
  deleting.value = true;
  try {
    await api.delete('/admin/questions/' + row.id);
    ElMessage.success('已删除题目');
    emit('changed');
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : '删除失败');
  } finally {
    deleting.value = false;
  }
}
function focus() {
  input.value?.focus();
}
onMounted(() => {
  if (!props.bankId) focus();
});
defineExpose({ focus, revealLast });
</script>

<template>
  <section class="question-list" aria-label="题目列表">
    <div class="list-tools">
      <div class="type-tabs" aria-label="按题型筛选" :class="{ many: filters.length >= 5 }">
        <button v-for="tab in filters" :key="tab.type" :aria-pressed="type === tab.type" @click="type = tab.type">
          {{ tab.label }} <span>{{ tab.count }}</span>
        </button>
      </div>
      <label class="list-search">
        <Search :size="16" />
        <input
          ref="input"
          type="search"
          v-model="search"
          :placeholder="bankId ? '搜索题干或文档正文' : '全库搜索题干或文档正文'"
          aria-label="搜索题干或文档正文"
        />
        <button
          v-if="search"
          class="desk-icon"
          aria-label="清除题干搜索"
          @click="
            search = '';
            focus();
          "
        >
          <X :size="15" />
        </button>
      </label>
    </div>
    <div ref="list" class="question-scroll" :aria-busy="busy" :inert="busy">
      <div v-if="error" class="desk-state" role="alert">
        {{ error }}<button class="desk-btn" @click="load">重新加载</button>
      </div>
      <div v-else-if="!result" class="desk-state" role="status">正在加载题目…</div>
      <div v-else-if="!result.rows.length" class="desk-state" role="status">
        <FileQuestion :size="36" />
        <template v-if="keyword || type"
          >没有匹配的题目<button class="desk-btn" @click="clear">清除筛选</button></template
        >
        <template v-else-if="bankId"
          >这个题库还没有题目<button class="desk-btn" @click="emit('create')">添加第一道题</button></template
        >
        <template v-else>暂无题目</template>
      </div>
      <table v-else>
        <colgroup>
          <col class="serial" />
          <col class="kind" />
          <col />
          <col class="answer" />
          <col class="points" />
          <col class="actions" />
        </colgroup>
        <thead>
          <tr>
            <th>序号</th>
            <th>题型</th>
            <th>题干</th>
            <th>答案</th>
            <th>分值</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody
          v-for="({ row, title, excerpt }, index) in visibleRows"
          :key="row.id"
          :class="{ open: expanded === row.id, recent: recent === row.id }"
          @animationend="recent = ''"
        >
          <tr class="question-line" @click="toggle(row.id)">
            <td>{{ (page - 1) * size + index + 1 }}</td>
            <td>
              <span :class="['type-tag', row.type]" :title="questionLabel(row)">{{ questionLabel(row) }}</span>
            </td>
            <td>
              <button class="stem" :aria-expanded="expanded === row.id" @click.stop="toggle(row.id)">
                <span>
                  {{ title[0] }}<mark v-if="title[1]">{{ title[1] }}</mark>{{ title[2] }}
                  <small v-if="excerpt">{{ excerpt[0] }}<mark>{{ excerpt[1] }}</mark>{{ excerpt[2] }}</small>
                </span>
                <ChevronDown :size="15" aria-hidden="true" />
              </button>
              <button v-if="!bankId" class="origin" @click.stop="emit('select', row.bank.subjectId, row.bankId)">
                {{ row.bank.subject.name }} / {{ row.bank.name }} ↗
              </button>
            </td>
            <td>
              <span class="key" :class="{ more: row.type === 'python' }">{{ answerText(row) || '—' }}</span>
            </td>
            <td>{{ row.score }}</td>
            <td @click.stop>
              <button class="desk-icon edit" :aria-label="row.type === 'python' ? '编辑文档' : '编辑题目'" :title="row.type === 'python' ? '编辑文档' : '编辑题目'" @click="emit('edit', row)">
                <Pencil :size="16" />
              </button>
              <button
                class="desk-icon remove"
                :aria-label="row.type === 'python' ? '删除文档' : '删除题目'"
                :title="row.type === 'python' ? '删除文档' : '删除题目'"
                :disabled="deleting"
                @click="remove(row)"
              >
                <Trash2 :size="16" />
              </button>
            </td>
          </tr>
          <tr v-if="expanded === row.id" class="details">
            <td colspan="6"><QuestionDetail :row="row" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer v-if="result && !error" aria-label="题目分页" :inert="busy">
      <span aria-live="polite">共 {{ result.meta.total }} 题</span>
      <ElSelect v-model="size" class="page-size" aria-label="每页题数" v-bind="selectDefaults" placement="top-start">
        <ElOption v-for="n in [10, 20, 50, 100]" :key="n" :value="n" :label="n + ' 题 / 页'" />
      </ElSelect>
      <div class="pager-buttons">
        <button :disabled="page <= 1" aria-label="上一页" @click="page--"><ChevronLeft :size="16" /></button>
        <button v-if="numbers[0] > 1" aria-label="第一页" @click="page = 1">1</button>
        <i v-if="numbers[0] > 2">…</i>
        <button v-for="n in numbers" :key="n" :aria-current="n === page ? 'page' : undefined" @click="page = n">
          {{ n }}
        </button>
        <span>{{ page }} / {{ pages }}</span>
        <i v-if="numbers.at(-1)! < pages - 1">…</i>
        <button v-if="numbers.at(-1)! < pages" aria-label="最后一页" @click="page = pages">{{ pages }}</button>
        <button :disabled="page >= pages" aria-label="下一页" @click="page++"><ChevronRight :size="16" /></button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.question-list {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  container-type: inline-size;
}
.list-tools,
.type-tabs,
.list-search,
footer,
.pager-buttons {
  display: flex;
  align-items: center;
}
.list-tools {
  justify-content: space-between;
  gap: 18px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 16px;
}
.type-tabs {
  gap: clamp(15px, 2.5cqw, 32px);
  overflow: auto;
  scrollbar-width: thin;
  align-self: stretch;
}
.type-tabs.many {
  column-gap: clamp(12px, 1.7cqw, 25px);
}
.type-tabs button {
  display: flex;
  gap: 6px;
  align-items: center;
  white-space: nowrap;
  color: #576881;
  font-weight: 500;
  font-size: 14px;
  height: 53px;
  border-bottom: 2px solid transparent;
  padding-top: 2px;
}
.type-tabs button span {
  color: #8593a8;
  font-size: 13px;
  font-weight: 500;
}
.type-tabs button[aria-pressed='true'] {
  border-color: var(--blue);
  font-weight: 650;
}
.type-tabs button:hover,
.type-tabs button[aria-pressed='true'],
.type-tabs button[aria-pressed='true'] span,
.key.more,
.origin {
  color: var(--blue);
}
.list-search {
  flex: none;
  width: clamp(188px, 22cqw, 250px);
  border: 1px solid #dae1eb;
  border-radius: 8px;
  gap: 8px;
  color: #74849d;
  padding: 0 9px 0 11px;
  height: 35px;
  margin-bottom: 6px;
}
.list-search:focus-within {
  border-color: #7496f0;
  box-shadow: 0 0 0 3px #edf2ff;
}
.list-search input {
  border: 0;
  outline: none;
  background: transparent;
  min-width: 0;
  flex: 1;
  font-size: 13px;
  color: #192a44;
}
.list-search input::placeholder {
  color: #8491a5;
}
.list-search input::-webkit-search-cancel-button {
  display: none;
}
.list-search button {
  width: 22px;
  height: 26px;
}
.question-scroll {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #cad4e2 transparent;
}
.question-scroll[aria-busy='true'] table {
  opacity: 0.6;
  pointer-events: none;
}
table {
  --serial: 68px;
  --kind: 122px;
  --cell: 8px;
  width: 100%;
  table-layout: fixed;
  border-spacing: 0;
  font-variant-numeric: tabular-nums;
}
.serial {
  width: var(--serial);
}
.kind {
  width: var(--kind);
}
.answer {
  width: 120px;
}
.points {
  width: 68px;
}
.actions {
  width: 96px;
}
th {
  background: #f5f7fb;
  font-size: 13px;
  color: #5e6e86;
  font-weight: 500;
  height: 41px;
  position: sticky;
  top: 0;
  text-align: left;
  z-index: 1;
}
th:first-child {
  border-radius: 7px 0 0 7px;
}
th:last-child {
  border-radius: 0 7px 7px 0;
}
:is(th, td):is(:first-child, :nth-child(5), :last-child) {
  text-align: center;
}
th,
td {
  padding: 0 var(--cell);
}
td {
  border-bottom: 1px solid #eaf0f6;
}
.question-line {
  cursor: pointer;
  height: 64px;
  color: #32435c;
}
.question-line:hover,
tbody.open {
  background: #f6f9ff;
}
.recent {
  animation: just-added 2.5s ease-out;
}
@keyframes just-added {
  0%,
  30% {
    background: #e4eeff;
  }
  100% {
    background: white;
  }
}
mark {
  background: #ffedb5;
  color: inherit;
}
tbody.open .question-line td {
  border-color: transparent;
}
.question-line td:first-child {
  color: #7989a0;
  font-size: 13px;
}
.question-line td:nth-child(3) {
  padding-block: 10px;
}
.type-tag {
  background: #eaf1ff;
  color: #2e62cf;
  font-size: 12px;
  font-weight: 500;
  line-height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  display: block;
  width: fit-content;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.multiple {
  background: #f2edff;
  color: #7448bc;
}
.judge {
  background: #e4f6ef;
  color: #137454;
}
.python {
  background: #fdf0e3;
  color: #94562a;
}
.reading {
  background: #e7f5fb;
  color: #187788;
}
.fill {
  background: #ffedf3;
  color: #ad4164;
}
.short {
  background: #f2f5dd;
  color: #526b14;
}
.stem {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  font-size: 14px;
  line-height: 1.55;
  color: #20324e;
}
.stem span,
.key {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.stem svg {
  flex: none;
  color: #a1adc1;
}
.stem small {
  display: block;
  font-size: 12px;
  color: #63728a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.open .stem svg {
  transform: rotate(180deg);
}
.open .stem span {
  display: block;
  white-space: pre-wrap;
}
.open .stem,
.question-line:hover .stem {
  color: var(--blue);
}
.key {
  font-weight: 600;
  font-size: 14px;
}
.key.more {
  font-size: 12px;
  font-weight: 500;
}
.origin {
  display: block;
  font-size: 12px;
  margin-top: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.origin:hover {
  text-decoration: underline;
}
.question-line td:last-child {
  white-space: nowrap;
  cursor: auto;
}
.remove:hover {
  background: #fff1ef;
  color: #be3939;
}
.details td {
  text-align: left;
  padding: 0;
}
footer {
  gap: 16px;
  min-height: 65px;
  color: #65758b;
  font-size: 13px;
  border-top: 1px solid var(--line);
  justify-content: space-between;
}
.page-size { width: 124px; }
.pager-buttons {
  gap: 5px;
  margin-left: auto;
}
.pager-buttons i {
  font-style: normal;
}
.pager-buttons button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 7px;
  color: #425570;
}
.pager-buttons button:hover {
  background: #f1f4fb;
}
.pager-buttons button[aria-current] {
  background: #e7efff;
  color: var(--blue);
  font-weight: 700;
}
.pager-buttons button:disabled {
  color: #b9c4d2;
  cursor: default;
}
.pager-buttons span {
  display: none;
}
@media (min-width: 901px) and (max-height: 820px) {
  .list-tools { margin-bottom: 11px; }
  .type-tabs button { height: 47px; }
  .question-line { height: 55px; }
  .question-line td:nth-child(3) { padding-block: 6px; }
  footer { min-height: 54px; }
}
@container (min-width:1200px) {
  table {
    --serial: 80px;
    --kind: 135px;
  }
  .answer {
    width: 15%;
  }
  .points {
    width: 90px;
  }
  .actions {
    width: 116px;
  }
  .stem {
    font-size: 15px;
  }
}
@container (max-width:880px) {
  .list-tools:has(.many) {
    flex-direction: column-reverse;
    align-items: stretch;
    gap: 0;
  }
  .list-tools:has(.many) .list-search {
    width: 100%;
    margin: 0;
  }
}
@container (max-width:780px) {
  table {
    --kind: 106px;
    --serial: 49px;
    --cell: 4px;
  }
  .answer {
    width: 12%;
  }
  .points {
    width: 48px;
  }
  .actions {
    width: 82px;
  }
  .type-tag {
    padding-inline: 6px;
  }
  .pager-buttons {
    gap: 2px;
  }
  .pager-buttons button {
    width: 28px;
  }
  footer {
    gap: 7px;
  }
}
@container (max-width:520px) {
  .list-tools {
    flex-direction: column-reverse;
    gap: 0;
    margin: 0;
  }
  .type-tabs {
    gap: 18px;
  }
  .type-tabs button {
    height: 46px;
    font-size: 13px;
  }
  .list-search {
    width: 100%;
    margin: 0;
  }
  table,
  tbody,
  td {
    display: block;
  }
  thead,
  colgroup {
    display: none;
  }
  .question-line {
    height: auto;
    display: grid;
    grid-template-columns: auto auto 1fr auto auto;
    gap: 0 9px;
    align-items: center;
    padding: 9px 0;
    border-bottom: 1px solid var(--line);
  }
  .question-line td {
    border: none;
    padding: 0;
    min-width: 0;
  }
  .question-line td:nth-child(3) {
    grid-row: 2;
    grid-column: 1/-1;
    padding: 4px 0;
  }
  .question-line td:nth-child(4) {
    display: flex;
    gap: 3px;
    color: #3a506c;
    font-size: 12px;
  }
  .question-line td:nth-child(4)::before {
    content: '答案';
    flex: none;
    color: #75859c;
  }
  .question-line td:nth-child(5) {
    font-size: 12px;
    color: #75859c;
  }
  .question-line td:nth-child(5)::after {
    content: ' 分';
  }
  .key {
    font-size: 12px;
    -webkit-line-clamp: 1;
  }
  .type-tag {
    font-size: 11px;
    line-height: 21px;
    max-width: 80px;
  }
  .stem span {
    -webkit-line-clamp: 3;
  }
  .question-line td:last-child {
    display: flex;
  }
  .details {
    display: block;
  }
  .pager-buttons button:not(:first-child, :last-child),
  .pager-buttons i {
    display: none;
  }
  .pager-buttons span {
    display: inline;
  }
  footer {
    gap: 6px;
    min-height: 54px;
    font-size: 12px;
  }
}
@container (max-width:355px) {
  .question-line td:nth-child(5) {
    display: none;
  }
  .question-line {
    grid-template-columns: auto auto 1fr auto;
  }
  .question-line td:nth-child(4)::before {
    display: none;
  }
}
</style>
