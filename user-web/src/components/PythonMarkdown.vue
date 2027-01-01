<script setup lang="ts">
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue';
import { showImagePreview, showToast } from 'vant';
import { copyTextToClipboard } from '../utils/clipboard';
import { decodeMarkdownCode, renderMarkdown } from '../utils/markdown';

const props = defineProps<{ markdown: string; textOnly?: boolean; previewImages?: boolean }>();
const renderedMarkdown = computed(() => renderMarkdown(props.markdown, props.textOnly));
const article = useTemplateRef('article');
let preview: ReturnType<typeof showImagePreview>;

function closePreview() {
  preview?.close();
  preview = undefined;
  window.removeEventListener('keydown', dismissPreview);
}

function dismissPreview(event: KeyboardEvent) {
  if (event.key === 'Escape') closePreview();
}

// Images in Markdown links retain their original action.
watch([article, renderedMarkdown, () => props.previewImages], ([element, , enabled]) => {
  closePreview();
  if (!element || !enabled) return;
  for (const image of element.querySelectorAll<HTMLImageElement>('img[src]')) {
    if (image.closest('a')) continue;
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', image.alt ? '放大查看' + image.alt : '放大查看图片');
  }
}, { flush: 'post' });
onBeforeUnmount(closePreview);

async function activate(event: MouseEvent | KeyboardEvent) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (props.previewImages && target instanceof HTMLImageElement && target.matches('[role="button"]')) {
    event.preventDefault();
    preview = showImagePreview({
      images: [target.currentSrc || target.src],
      showIndex: false,
      closeable: true,
      onClose: closePreview
    });
    window.addEventListener('keydown', dismissPreview);
    return;
  }
  if (event instanceof KeyboardEvent) return;
  const button = target.closest<HTMLButtonElement>('[data-md-copy="code"]');
  if (!button) return;
  const code = decodeMarkdownCode(button.dataset.code || '');
  if (!code) return;
  if (await copyTextToClipboard(code)) {
    showToast('代码已复制');
    return;
  }
  showToast({ type: 'fail', message: '复制失败，请长按选择代码复制' });
}
</script>

<template>
  <div
    ref="article"
    class="qx-markdown-answer"
    :class="{ 'document-markdown': previewImages }"
    v-html="renderedMarkdown"
    @click="activate"
    @keydown.enter.space="activate"
  ></div>
</template>

<style scoped>
.document-markdown {
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;
}
.document-markdown :deep(img) {
  max-width: 100%;
  height: auto;
  vertical-align: middle;
}
.document-markdown :deep(img[role="button"]) { cursor: zoom-in; }
.document-markdown :deep(img:focus-visible) { outline: 2px solid #285ce6; outline-offset: -2px; }
.document-markdown :deep(ul) { list-style: disc outside; }
.document-markdown :deep(ul ul) { list-style-type: circle; }
.document-markdown :deep(ol) { list-style: decimal outside; }
</style>
