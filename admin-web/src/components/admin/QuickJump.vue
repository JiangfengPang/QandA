<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { useRouter, type RouteLocationRaw } from 'vue-router';
import { BookOpenText, CornerDownLeft, FileSearch, Folder, Search, Users, X } from '@lucide/vue';
import { links } from './navigation';
import { api } from '../../api/request';
import type { SubjectNode } from '../workspace/types';

const router = useRouter();
const picker = useTemplateRef('picker');
const input = useTemplateRef('input');
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
const search = shallowRef('');
const subjects = shallowRef<SubjectNode[]>([]);
const active = shallowRef(0);
const error = shallowRef(false);
const pending = shallowRef(false);
let request: AbortController | undefined;

const choices = computed(() => {
  const term = search.value.trim();
  const matches = (text: string) => text.toLowerCase().includes(term.toLowerCase());
  const pages = links.filter(item => matches(item.label + ' ' + item.keywords))
    .map(item => ({ title: item.label, detail: '页面', icon: item.icon, to: item.path }));
  // Don't place an action under the pointer and then replace it with a late catalog hit.
  if (!term || pending.value) return pages;
  const catalog = subjects.value.flatMap(subject => [
    { title: subject.name, detail: '科目', icon: Folder, to: { path: '/workspace', query: { subjectId: subject.id } } },
    ...subject.banks.map(bank => ({
      title: bank.name, detail: subject.name, icon: BookOpenText, to: { path: '/workspace', query: { subjectId: subject.id, bankId: bank.id } }
    }))
  ]).filter(item => matches(item.title));
  return [...pages, ...catalog,
    { title: '在全部题目中搜索“' + term + '”', detail: '题干与正文', icon: FileSearch, to: { path: '/workspace', query: { q: term } } },
    { title: '在答题用户中搜索“' + term + '”', detail: '昵称与邮箱', icon: Users, to: { path: '/users', query: { keyword: term } } }
  ];
});
async function open() {
  search.value = '';
  active.value = 0;
  subjects.value = [];
  error.value = false;
  picker.value?.showModal();
  input.value?.focus();
  request?.abort();
  const { signal } = request = new AbortController();
  pending.value = true;
  try {
    const data = await api.get<SubjectNode[]>('/admin/tree', { signal });
    if (!signal.aborted) subjects.value = data;
  } catch {
    if (!signal.aborted) error.value = true;
  } finally {
    if (!signal.aborted) pending.value = false;
  }
}
function select(to?: RouteLocationRaw) {
  if (!to) return;
  picker.value?.close();
  void router.push(to);
}
async function move(delta: number) {
  const length = choices.value.length;
  if (!length) return;
  active.value = (active.value + delta + length) % length;
  await nextTick();
  picker.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function keydown(event: KeyboardEvent) {
  if (event.isComposing || event.defaultPrevented) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    const overlays = document.querySelectorAll('dialog[open], .el-overlay, [aria-modal="true"]');
    if (Array.from(overlays).some(element => element.getClientRects().length > 0)) return;
    event.preventDefault();
    void open();
  }
}
function navigate(event: KeyboardEvent) {
  if (event.isComposing || !['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'Enter') select(choices.value[active.value]?.to);
  else void move(event.key === 'ArrowDown' ? 1 : -1);
}
onMounted(() => window.addEventListener('keydown', keydown));
onBeforeUnmount(() => {
  request?.abort();
  window.removeEventListener('keydown', keydown);
});
</script>

<template>
  <button class="jump" type="button" @click="open">
    <Search :size="16" />查找功能、科目或题库<kbd>{{ shortcut }}</kbd>
  </button>
  <dialog ref="picker" aria-label="快速查找" @click.self="picker?.close()" @close="request?.abort()">
    <div class="picker-body">
      <label>
        <Search :size="20"/>
        <input ref="input" v-model="search" placeholder="搜索功能、科目、题库或题目" aria-label="快速查找"
          role="combobox" aria-controls="jump-options" aria-expanded="true" :aria-activedescendant="choices.length ? 'choice-' + active : undefined"
          autocomplete="off" @input="active = 0" @keydown="navigate" />
        <button class="admin-icon" type="button" aria-label="关闭查找" @click="picker?.close()"><X :size="17"/></button>
      </label>
      <div id="jump-options" role="listbox" aria-label="查找结果">
        <button v-for="(item, index) in choices" :id="'choice-' + index" :key="JSON.stringify(item.to)" type="button"
          role="option" :aria-selected="index === active" tabindex="-1" @click="select(item.to)">
          <component :is="item.icon" :size="17"/><span>{{ item.title }}</span><small>{{ item.detail }}</small>
          <CornerDownLeft :size="15"/>
        </button>
      </div>
      <footer>
        <span v-if="pending">正在加载题库…</span>
        <span v-else-if="error" role="alert">暂时无法加载题库目录</span>
        <span v-else>↑ ↓ 选择，回车打开</span>
        <span>Esc 关闭</span>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
button { background: none; font: inherit; color: inherit; border: none; }
.jump {
  display: flex; align-items: center; gap: 9px; font-size: 13px; color: #637590; width: min(305px,33vw);
  background: var(--subtle); border-radius: 8px; padding: 0 9px 0 12px; border: 1px solid var(--line); height: 35px;
}
.jump:hover { border-color: #c4d4fb; color: var(--blue); }
kbd { font-family: inherit; font-size: 12px; margin-left: auto; border: 1px solid #dce4f1; background: white; border-radius: 4px; padding: 0 5px; }
dialog {
  border: 1px solid var(--line); border-radius: 16px; padding: 0; margin: 13vh auto auto;
  box-shadow: 0 25px 80px #15274a30; width: min(580px,90vw); color: var(--ink);
}
dialog::backdrop { background: #14264355; }
label, [role=option], footer { display: flex; align-items: center; gap: 12px; }
label { padding: 13px 15px 13px 21px; color: var(--muted); border-bottom: 1px solid var(--line); }
input { flex: 1; outline: 0; font-size: 16px; color: var(--ink); border: 0; }
[role=listbox] { max-height: min(52vh,430px); overflow: auto; padding: 8px; scrollbar-width: thin; }
[role=option] { min-height: 44px; width: 100%; color: #354867; border-radius: 7px; padding: 10px 13px; text-align: left; }
[role=option] span, small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
small { max-width: 36%; margin-left: auto; font-size: 12px; color: var(--muted); }
[role=option] svg:last-child { visibility: hidden; }
[role=option][aria-selected=true] svg:last-child { visibility: visible; }
[role=option]:hover { background: var(--subtle); }
[role=option][aria-selected=true] { background: var(--soft); color: var(--blue); }
footer { border-top: 1px solid var(--line); padding: 12px 20px; justify-content: space-between; font-size: 12px; color: var(--muted); }
</style>
