<script setup lang="ts">
import { PanelLeft, RefreshCw, Search } from '@lucide/vue';

defineProps<{ loading: boolean; showDirectory: boolean }>();
defineEmits<{ refresh: []; search: []; toggle: [] }>();
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
</script>

<template>
  <Teleport defer to="#workspace-tools">
    <h1>题库工作台</h1>
    <button class="admin-icon directory-toggle" :title="showDirectory ? '收起目录' : '打开目录'"
      :aria-label="showDirectory ? '收起目录' : '打开目录'" :aria-expanded="showDirectory" @click="$emit('toggle')">
      <PanelLeft :size="16" />目录
    </button>
    <button class="desk-search-all" aria-label="搜索全部题库的题目" title="全库搜索" @click="$emit('search')">
      <Search :size="16" /><span>全库搜索</span><kbd>{{ shortcut }}</kbd>
    </button>
    <button class="admin-icon" aria-label="刷新工作台" title="刷新工作台" :disabled="loading" @click="$emit('refresh')">
      <RefreshCw :class="{ spinning: loading }" :size="17" />
    </button>
  </Teleport>
</template>

<style scoped>
h1 { font-size: 17px; line-height: 20px; font-weight: 630; margin: 0; white-space: nowrap; }
.directory-toggle { font-size: 13px; height: 30px; gap: 5px; width: auto; padding: 0 8px; }
.directory-toggle[aria-expanded=true] { color: var(--blue); background: var(--soft); }
.desk-search-all {
  display: flex; align-items: center; gap: 9px; background: var(--subtle); padding: 0 9px 0 12px; font-size: 13px;
  border-radius: 8px; color: #556984; height: 35px; border: 1px solid var(--line); margin-left: auto; white-space: nowrap;
}
.desk-search-all:hover { color: var(--blue); border-color: #c4d4fb; }
kbd { font: inherit; font-size: 12px; background: white; border: 1px solid var(--line); padding: 1px 5px; border-radius: 4px; margin-left: 34px; }
@media(max-width: 900px) { kbd, .desk-search-all span { display: none; } }
</style>
