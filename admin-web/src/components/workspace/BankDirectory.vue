<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, FileText, Plus, Search, X } from '@lucide/vue';
import BookCover from '../admin/BookCover.vue';
import DirectoryActions from './DirectoryActions.vue';
import { filterDirectory } from './directory';
import { useDirectoryOrder } from './useDirectoryOrder';
import type { SubjectNode } from './types';

const props = defineProps<{
  subjects: SubjectNode[];
  subjectId?: string;
  bankId?: string;
  loading: boolean;
  error: string;
}>();
const emit = defineEmits<{
  select: [subjectId: string, bankId?: string];
  'create-subject': [];
  'create-bank': [subjectId: string];
  'edit-subject': [subjectId: string];
  'edit-bank': [subjectId: string, bankId: string];
  refresh: [];
}>();

const storageKey = 'qanda-admin-workspace-expanded-subject-ids';
const searchBox = useTemplateRef('searchBox');
const results = useTemplateRef('results');
const search = shallowRef('');
const keyword = computed(() => search.value.trim().toLowerCase());
const visible = computed(() => filterDirectory(props.subjects, keyword.value));
const expanded = ref(new Set<string>(storedIds()));
const searchExpanded = ref(new Set<string>());
const open = computed(() => keyword.value ? searchExpanded.value : expanded.value);
const allOpen = computed(() => visible.value.every(item => open.value.has(item.id)));
const expandLabel = computed(() => allOpen.value ? '全部折叠' : '全部展开');
const sortHint = '拖动排序，或按 Alt + ↑ / ↓ 移动';
const { saving, canOrder, start, over, leave, drop, end, shift, dragStyle } = useDirectoryOrder(
  () => props.subjects,
  () => props.loading || !!props.error || !!keyword.value,
  () => emit('refresh')
);

function storedIds(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(saved)) return saved.filter(id => typeof id === 'string');
  } catch { /* Private browsing can restrict storage. */ }
  return [];
}

watch(expanded, ids => {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...ids]));
  } catch { /* Keep the current tab usable without storage. */ }
}, { deep: true });

function toggle(id: string) {
  if (open.value.has(id)) open.value.delete(id);
  else open.value.add(id);
}

function toggleAll() {
  const ids = allOpen.value ? [] : visible.value.map(subject => subject.id);
  if (keyword.value) searchExpanded.value = new Set(ids);
  else expanded.value = new Set(ids);
}

function clearSearch() {
  search.value = '';
  searchBox.value?.focus();
}

function escapeSearch(event: KeyboardEvent) {
  if (!search.value || event.isComposing) return;
  event.stopPropagation();
  clearSearch();
}

function select(subjectId: string, bankId?: string) {
  open.value.add(subjectId);
  emit('select', subjectId, bankId);
}

function selectFirst(event: KeyboardEvent) {
  if (!keyword.value || event.isComposing) return;
  const first = visible.value[0];
  if (!first) return;
  const matchingSubject = first.name.toLowerCase().includes(keyword.value);
  select(first.id, matchingSubject ? undefined : first.banks[0]?.id);
}

async function revealSelection() {
  if (!props.subjectId) return;
  const subject = visible.value.find(item => item.id === props.subjectId);
  if (keyword.value && (!subject || (props.bankId && !subject.banks.some(item => item.id === props.bankId)))) {
    search.value = '';
  }
  expanded.value.add(props.subjectId);
  open.value.add(props.subjectId);
  await nextTick();
  results.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
}

watch([() => props.subjectId, () => props.bankId, () => !!props.subjects.length], revealSelection, { immediate: true });
watch(keyword, value => {
  if (value) {
    searchExpanded.value = new Set(visible.value.map(item => item.id));
    results.value?.scrollTo({ top: 0 });
  } else {
    void revealSelection();
  }
});
</script>

<template>
  <nav class="bank-directory" aria-label="题库目录">
    <header class="directory-heading">
      <h2>题库目录</h2>
      <button
        class="icon-button"
        type="button"
        :title="expandLabel"
        :aria-label="expandLabel"
        :disabled="!visible.length"
        @click="toggleAll"
      >
        <component :is="allOpen ? ChevronsDownUp : ChevronsUpDown" :size="17" aria-hidden="true" />
      </button>
      <button class="icon-button" type="button" title="新增科目" aria-label="新增科目" @click="emit('create-subject')">
        <Plus :size="19" aria-hidden="true" />
      </button>
    </header>
    <div class="directory-search">
      <Search :size="16" aria-hidden="true" />
      <input
        ref="searchBox"
        v-model="search"
        type="search"
        aria-label="搜索科目或题库"
        placeholder="搜索科目或题库"
        autocomplete="off"
        @keydown.enter="selectFirst"
        @keydown.esc="escapeSearch"
      />
      <button v-if="search" class="icon-button" type="button" aria-label="清除搜索" @click="clearSearch">
        <X :size="15" aria-hidden="true" />
      </button>
    </div>

    <div ref="results" class="directory-results" :aria-busy="loading || saving">
      <div v-if="error" role="alert" class="directory-state">
        {{ error }}
        <button type="button" @click="emit('refresh')">重新加载</button>
      </div>
      <div v-else-if="!subjects.length && loading" class="directory-state" role="status">正在加载目录…</div>
      <div v-else-if="!subjects.length" class="directory-state">
        暂无科目
        <button type="button" @click="emit('create-subject')">新增科目</button>
      </div>
      <div v-else-if="!visible.length" class="directory-state" role="status">
        没有匹配的科目或题库
        <button type="button" @click="clearSearch">清除搜索</button>
      </div>
      <ul v-if="visible.length" class="directory-list">
        <li
          v-for="(subject, index) in visible"
          :key="subject.id"
          :class="dragStyle(subject)"
          @dragover="over($event, subject)"
          @dragleave="leave($event, subject)"
          @drop="drop($event, subject)"
        >
          <div
            class="directory-row subject-row"
            :class="{ current: subject.id === subjectId && (!bankId || !open.has(subject.id)) }"
            :draggable="canOrder && subjects.length > 1"
            @dragstart="start($event, subject)"
            @dragend="end"
          >
            <button
              class="icon-button toggle"
              type="button"
              :aria-expanded="open.has(subject.id)"
              :aria-label="(open.has(subject.id) ? '折叠' : '展开') + subject.name"
              @click="toggle(subject.id)"
            >
              <ChevronRight :size="15" aria-hidden="true" />
            </button>
            <button
              class="row-link"
              type="button"
              :aria-current="subject.id === subjectId && !bankId ? 'page' : undefined"
              :title="canOrder && subjects.length > 1 ? subject.name + ' · ' + sortHint : subject.name"
              :aria-keyshortcuts="canOrder && subjects.length > 1 ? 'Alt+ArrowUp Alt+ArrowDown' : undefined"
              @click="select(subject.id)"
              @keydown.alt.up.prevent="shift(subject, -1)"
              @keydown.alt.down.prevent="shift(subject, 1)"
            >
              <BookCover :id="subject.id" :color="subject.color" style="--book-width: 18px" />
              <span class="row-name">{{ subject.name }}</span>
              <span v-if="!subject.isActive" class="inactive">停用</span>
              <span v-if="subject.banks.length < subject.bankCount" class="count"
                :aria-label="'匹配 ' + subject.banks.length + ' 个题库，共 ' + subject.bankCount + ' 个题库'">
                {{ subject.banks.length }}/{{ subject.bankCount }}
              </span>
              <span v-else class="count" :aria-label="subject.bankCount + ' 个题库'">{{ subject.bankCount }}</span>
            </button>
            <DirectoryActions
              subject :name="subject.name" :index="index" :size="subjects.length" :can-order="canOrder"
              @create="emit('create-bank', subject.id)"
              @edit="emit('edit-subject', subject.id)"
              @move="shift(subject, $event)"
            />
          </div>
          <ul v-if="open.has(subject.id)" class="directory-list bank-list">
            <li
              v-for="(bank, bankIndex) in subject.banks"
              :key="bank.id"
              class="directory-row bank-row"
              :class="[dragStyle(bank), { current: bank.id === bankId }]"
              :draggable="canOrder && subject.banks.length > 1"
              @dragstart="start($event, bank)"
              @dragover="over($event, bank)"
              @dragleave="leave($event, bank)"
              @drop="drop($event, bank)"
              @dragend="end"
            >
              <button
                class="row-link"
                type="button"
                :aria-current="bank.id === bankId ? 'page' : undefined"
                :title="canOrder && subject.banks.length > 1 ? bank.name + ' · ' + sortHint : bank.name"
                :aria-keyshortcuts="canOrder && subject.banks.length > 1 ? 'Alt+ArrowUp Alt+ArrowDown' : undefined"
                @click="select(subject.id, bank.id)"
                @keydown.alt.up.prevent="shift(bank, -1)"
                @keydown.alt.down.prevent="shift(bank, 1)"
              >
                <FileText :size="15" aria-hidden="true" />
                <span class="row-name">{{ bank.name }}</span>
                <span v-if="!bank.isActive" class="inactive">停用</span>
                <span class="count">{{ bank.questionCount }} 题</span>
              </button>
              <DirectoryActions
                :name="bank.name" :index="bankIndex" :size="subject.banks.length" :can-order="canOrder"
                @edit="emit('edit-bank', subject.id, bank.id)"
                @move="shift(bank, $event)"
              />
            </li>
            <li v-if="!subject.banks.length" class="empty-subject">
              <button type="button" @click="emit('create-bank', subject.id)">
                <Plus :size="15" aria-hidden="true" />新增题库
              </button>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </nav>
</template>

<style scoped>
.bank-directory {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  min-height: 0;
  background: #fbfcfe;
  color: #18283f;
  font-size: 14px;
  --action-visibility: 0;
  --action-hover: #fff;
}
.bank-directory button {
  display: flex;
  align-items: center;
  padding: 0;
  border: 0;
  border-radius: 6px;
  font: inherit;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.bank-directory button:disabled { opacity: .45; cursor: default; }
.bank-directory button:focus-visible { outline: 2px solid #285ce6; outline-offset: -2px; }
.bank-directory :deep(svg) { flex: none; }
.directory-heading {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 17px 14px 12px 21px;
}
.directory-heading h2 {
  margin: 0 auto 0 0;
  font-size: 16px;
  font-weight: 650;
}
.bank-directory .icon-button {
  justify-content: center;
  width: 30px;
  height: 30px;
  color: #56667e;
}
.bank-directory .icon-button:enabled:hover { color: #285ce6; background: #e6efff; }
.directory-search {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  margin: 0 16px 15px;
  padding: 0 3px 0 10px;
  background: white;
  color: #78889f;
  border: 1px solid #dbe3ee;
  border-radius: 8px;
}
.directory-search:focus-within {
  border-color: #285ce6;
  box-shadow: 0 0 0 3px #285ce619;
}
.directory-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  padding: 0;
  outline: 0;
  color: #18283f;
  font-size: 13px;
  background: transparent;
}
.directory-search input::placeholder { color: #718197; }
.directory-search input::-webkit-search-cancel-button { appearance: none; }
.directory-results {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0 10px 20px;
  scrollbar-width: thin;
  scrollbar-color: #cdd7e5 transparent;
}
.directory-list { padding: 0; margin: 0; list-style: none; }
.directory-list li { position: relative; }
.directory-list li + li { margin-top: 2px; }
.directory-row {
  display: flex;
  align-items: center;
  gap: 3px;
  min-height: 40px;
  padding: 0 4px;
  border-radius: 7px;
}
.directory-row:hover, .directory-row:focus-within {
  background: #edf1f7;
  --action-visibility: 1;
}
.directory-row.current {
  background: #e6efff;
  color: #285ce6;
  font-weight: 600;
  --action-visibility: 1;
}
.directory-row .row-link {
  flex: 1;
  min-width: 0;
  align-self: stretch;
  gap: 8px;
  text-align: left;
}
.directory-row[draggable="true"] .row-link svg { cursor: grab; }
.row-link .row-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.subject-row { font-weight: 590; min-height: 44px; }
.subject-row .toggle { width: 23px; }
.toggle[aria-expanded="true"] svg { transform: rotate(90deg); }
.count, .inactive {
  flex: none;
  font-size: 12px;
  font-weight: 450;
  color: #66778f;
  font-variant-numeric: tabular-nums;
}
.current .count { color: #285ce6; }
.inactive { color: #9d511e; }
.bank-list {
  position: relative;
  padding: 2px 0 4px 29px;
}
.bank-list::before {
  content: '';
  position: absolute;
  inset: 1px auto 7px 15px;
  width: 1px;
  background: #dbe3ef;
}
.bank-row {
  padding-left: 10px;
  color: #4d5e76;
  min-height: 36px;
  font-size: 13.5px;
}
.bank-row:not(.current) .row-link svg { color: #8291a9; }
.directory-state {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 24px 6px;
  text-align: center;
  font-size: 13px;
  color: #63748c;
  overflow-wrap: anywhere;
}
.directory-state button, .empty-subject button {
  min-height: 36px;
  padding: 0 10px;
  gap: 8px;
  color: #285ce6;
  font-size: 13px;
}
.moving { opacity: .45; }
.insert-before::before, .insert-after::after {
  content: '';
  position: absolute;
  height: 2px;
  inset-inline: 2px;
  border-radius: 2px;
  background: #285ce6;
}
.insert-before::before { top: -2px; }
.insert-after::after { bottom: -2px; }
@media (hover: none), (pointer: coarse) {
  .directory-heading { padding-block: 9px; }
  .bank-directory .icon-button { width: 38px; height: 40px; }
  .directory-search input { font-size: 16px; }
  .directory-row, .empty-subject button { min-height: 44px; }
  .bank-list { padding-left: 30px; }
  .bank-list::before { left: 22px; }
}
</style>
