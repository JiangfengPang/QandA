<script setup lang="ts">
import { FileText, Pencil, ChevronRight, FolderOpen } from '@lucide/vue';
import type { SubjectNode } from './types';

defineProps<{ subject: SubjectNode }>();
defineEmits<{
  edit: [subjectId: string, bankId: string];
  select: [subjectId: string, bankId: string];
  create: [];
}>();
</script>

<template>
  <div v-if="!subject.banks.length" class="desk-state">
    <FolderOpen :size="39" />这个科目还没有题库
    <button class="desk-btn" @click="$emit('create')">创建第一个题库</button>
  </div>
  <section v-else class="subject-banks">
    <header class="unit">
      <span>题库名称</span><span>题量</span><span>状态</span><span>修改日期</span><span>操作</span>
    </header>
    <div v-for="bank in subject.banks" :key="bank.id" class="unit" @click="$emit('select', subject.id, bank.id)">
      <button>
        <FileText :size="17" /><span>{{ bank.name }}</span>
      </button>
      <span>{{ bank.questionCount }} 题</span>
      <span :class="{ active: bank.isActive }">{{ bank.isActive ? '已启用' : '已停用' }}</span>
      <time>{{ bank.updatedAt?.slice(0, 10) }}</time>
      <div>
        <button
          class="desk-icon"
          :aria-label="'编辑题库 ' + bank.name"
          @click.stop="$emit('edit', subject.id, bank.id)"
        >
          <Pencil :size="16" />
        </button>
        <ChevronRight :size="16" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.subject-banks {
  overflow: auto;
  margin-top: 18px;
  min-height: 0;
  container-type: inline-size;
}
.unit {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 12% 14% 20% 68px;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  color: #60728a;
  font-size: 13px;
}
header.unit {
  position: sticky;
  top: 0;
  background: #f5f7fb;
  border-radius: 7px;
}
div.unit {
  border-bottom: 1px solid var(--line);
  cursor: pointer;
}
div.unit:hover {
  background: #f6f9ff;
}
.unit > button,
.unit > div {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
}
.unit > button {
  font-size: 14px;
  font-weight: 500;
  color: #253855;
  overflow-wrap: anywhere;
}
.unit > button:hover {
  color: var(--blue);
}
.unit > button svg {
  flex: none;
  color: #718bb8;
}
.unit > span:last-child {
  text-align: center;
}
.active {
  color: #13825c;
}
@container (max-width:610px) {
  .unit {
    grid-template-columns: minmax(0, 1fr) auto 44px 38px;
    padding: 10px 3px;
    font-size: 12px;
  }
  .unit > button {
    font-size: 13px;
  }
  .unit time,
  .unit > span:nth-child(4),
  .unit > div > svg,
  .unit > button svg {
    display: none;
  }
}
</style>
