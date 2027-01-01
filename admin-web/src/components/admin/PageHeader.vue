<script setup lang="ts">
defineProps<{ title: string; count?: number | string }>();
</script>

<template>
  <header class="page-heading">
    <h1>{{ title }}<span v-if="count != null">{{ typeof count === 'number' ? count.toLocaleString('zh-CN') : count }}</span></h1>
    <div v-if="$slots.default" class="heading-tools"><slot /></div>
  </header>
</template>

<style scoped>
.page-heading, .heading-tools, h1 { display: flex; align-items: center; gap: 12px; }
.page-heading { justify-content: space-between; margin-bottom: 24px; min-height: 38px; flex-wrap: wrap; }
.heading-tools { gap: 10px; flex-wrap: wrap; }
.heading-tools :deep(.el-button + .el-button) { margin-left: 0; }
h1 { margin: 0; font-weight: 660; color: var(--ink); font-size: 26px; line-height: 1.35; letter-spacing: -.55px; }
h1 span { color: var(--muted); font-size: 15px; font-weight: 550; letter-spacing: 0; margin-top: 4px; }
@media (max-height: 800px) { .page-heading { margin-bottom: 18px; } h1 { font-size: 24px; } }
</style>
