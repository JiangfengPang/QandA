<script setup lang="ts">
import { CircleAlert, SearchX, Users } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';

defineProps<{ error?: string; busy: boolean; filtered: boolean; name: string }>();
defineEmits<{ retry: []; reset: [] }>();
</script>

<template>
  <div class="account-state" :role="error ? 'alert' : 'status'">
    <span v-if="busy">正在加载…</span>
    <template v-else-if="error">
      <CircleAlert :size="30" :stroke-width="1.6" />
      <strong>无法加载{{ name }}</strong>
      <span>{{ error }}</span>
      <ElButton @click="$emit('retry')">重新加载</ElButton>
    </template>
    <template v-else-if="filtered">
      <SearchX :size="32" :stroke-width="1.5" />
      <strong>没有符合条件的{{ name }}</strong>
      <ElButton @click="$emit('reset')">清空筛选</ElButton>
    </template>
    <template v-else>
      <Users :size="32" :stroke-width="1.5" />
      <strong>暂无{{ name }}</strong>
    </template>
  </div>
</template>

<style scoped>
.account-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 225px;
  color: var(--muted);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.account-state svg { color: #91a1bb; }
.account-state strong { font-weight: 500; color: var(--ink); }
</style>
