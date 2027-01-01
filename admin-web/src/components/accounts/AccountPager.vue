<script setup lang="ts">
import { ElPagination } from 'element-plus/es/components/pagination/index';

defineProps<{ total: number; disabled?: boolean }>();
const page = defineModel<number>('page', { required: true });
const size = defineModel<number>('size', { required: true });
</script>

<template>
  <footer v-if="total" class="accounts-pager">
    <span>共 {{ total.toLocaleString('zh-CN') }} 人</span>
    <ElPagination v-model:page-size="size" v-model:current-page="page" :total="total"
      :disabled="disabled" :page-sizes="[10, 20, 50, 100]" layout="sizes, prev, pager, next" />
  </footer>
</template>

<style scoped>
.accounts-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
  font-size: 13px;
  color: var(--muted);
}
</style>
