<script setup lang="ts">
import { ArrowDown, ArrowUp, Pencil, Plus } from '@lucide/vue';
import { ElDropdownItem } from 'element-plus/es/components/dropdown/index';
import RowMenu from '../admin/RowMenu.vue';

defineProps<{
  name: string;
  subject?: boolean;
  index: number;
  size: number;
  canOrder: boolean;
}>();

const emit = defineEmits<{
  create: [];
  edit: [];
  move: [step: -1 | 1];
}>();
</script>

<template>
  <RowMenu :label="name + ' 的更多操作'">
    <ElDropdownItem v-if="subject" @click="emit('create')">
      <Plus :size="15" aria-hidden="true" />新增题库
    </ElDropdownItem>
    <ElDropdownItem @click="emit('edit')">
      <Pencil :size="15" aria-hidden="true" />{{ subject ? '编辑科目' : '编辑题库' }}
    </ElDropdownItem>
    <template v-if="canOrder && size > 1">
      <ElDropdownItem divided :disabled="index === 0" @click="emit('move', -1)">
        <ArrowUp :size="15" aria-hidden="true" />上移
      </ElDropdownItem>
      <ElDropdownItem :disabled="index === size - 1" @click="emit('move', 1)">
        <ArrowDown :size="15" aria-hidden="true" />下移
      </ElDropdownItem>
    </template>
  </RowMenu>
</template>
