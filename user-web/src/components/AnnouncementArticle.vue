<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Pin } from '@lucide/vue';
import type { AnnouncementItem } from '../data/announcementMock';
import { copyTextToClipboard } from '../utils/clipboard';
import { decodeMarkdownCode, renderMarkdown } from '../utils/markdown';
import '../styles/announcements.css';

const { item, pageTitle } = defineProps<{ item: AnnouncementItem; pageTitle?: boolean }>();
const html = computed(() => renderMarkdown(item.content.join('\n')));
const copyMessage = shallowRef('');

async function handleCopy(event: MouseEvent) {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLButtonElement>('[data-md-copy="code"]');
  if (!button) return;
  copyMessage.value = '';
  const copied = await copyTextToClipboard(decodeMarkdownCode(button.dataset.code || ''));
  copyMessage.value = copied ? '已复制' : '请手动复制';
  button.textContent = copyMessage.value;
  window.setTimeout(() => { button.textContent = '复制代码'; }, 2000);
}
</script>

<template>
  <article class="notice-article">
    <div class="notice-category">
      <span v-if="item.pinned || item.isPinned"><Pin :size="14" aria-hidden="true" />置顶</span>
      {{ item.category }}
    </div>
    <component :is="pageTitle ? 'h1' : 'h2'" class="notice-title">{{ item.title }}</component>
    <div class="notice-byline">
      <span>{{ item.publisher }}</span>
      <time :datetime="item.publishedAt.replace(' ', 'T')">{{ item.publishedAt }}</time>
      <span>{{ item.readCount ?? 0 }} 人已读</span>
    </div>
    <div class="qx-announcement-markdown" @click="handleCopy" v-html="html"></div>
    <span class="notice-copy-status" role="status">{{ copyMessage }}</span>
  </article>
</template>
