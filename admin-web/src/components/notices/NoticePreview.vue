<script setup lang="ts">
import { computed } from 'vue';
import { Pencil, Pin } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElDrawer } from 'element-plus/es/components/drawer/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { decodeMarkdownCode, renderMarkdown } from '../../utils/markdown';
import type { Notice } from './notice';

const { notice } = defineProps<{ notice: Notice }>();
const emit = defineEmits<{ close: []; edit: [] }>();
const html = computed(() => renderMarkdown(notice.content.join('\n')));

async function copy(event: MouseEvent) {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-md-copy="code"]');
  if (!button) return;
  try {
    await navigator.clipboard.writeText(decodeMarkdownCode(button.dataset.code ?? ''));
    ElMessage.success('代码已复制');
  } catch {
    ElMessage.warning('复制失败，请手动复制');
  }
}
</script>

<template>
  <ElDrawer :model-value="true" title="公告预览" size="min(720px, 82vw)" append-to-body @closed="emit('close')">
    <article class="notice-preview">
      <div class="label">
        <span v-if="notice.isPinned || notice.pinned"><Pin :size="14" aria-hidden="true" />置顶</span>
        {{ notice.categoryLabel || notice.category }}
      </div>
      <h2>{{ notice.title }}</h2>
      <div class="byline">
        <span>{{ notice.publisher }}</span>
        <time :datetime="notice.publishedAt.replace(' ', 'T')">{{ notice.publishedAt }}</time>
        <span>{{ notice.readCount.toLocaleString('zh-CN') }} 人已读</span>
      </div>
      <div class="admin-markdown-body" @click="copy" v-html="html" />
    </article>
    <template #footer>
      <ElButton @click="emit('close')">关闭</ElButton>
      <ElButton type="primary" @click="emit('edit')"><Pencil :size="16" aria-hidden="true" />编辑公告</ElButton>
    </template>
  </ElDrawer>
</template>

<style scoped>
.notice-preview {
  margin-inline: 8px;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.label, .label span, .byline {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--blue);
}
.label span { color: #ac6116; gap: 4px; }
.notice-preview h2 {
  font-size: 25px;
  font-weight: 650;
  line-height: 1.5;
  margin: 8px 0 12px;
}
.byline {
  padding-bottom: 20px;
  margin-bottom: 24px;
  color: var(--muted);
  border-bottom: 1px solid var(--line);
}
.admin-markdown-body { overflow-x: auto; font-size: 15px; }
</style>
