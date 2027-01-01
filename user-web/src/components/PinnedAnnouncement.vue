<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, shallowRef, useTemplateRef, watchPostEffect } from 'vue';
import { ApiError } from '../api/request';
import { useAnnouncementsStore } from '../stores/announcements';

const AnnouncementArticle = defineAsyncComponent(() => import('./AnnouncementArticle.vue'));
const announcements = useAnnouncementsStore();
const pinned = computed(() => announcements.items.find(item => (item.pinned || item.isPinned) && !item.read));
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const article = useTemplateRef('article');
const saving = shallowRef(false);
const failed = shallowRef(false);

watchPostEffect(() => {
  if (pinned.value && article.value) {
    if (!dialog.value?.open) dialog.value?.showModal();
  } else {
    dialog.value?.close();
    failed.value = false;
  }
});
onBeforeUnmount(() => dialog.value?.close());

async function confirm() {
  if (!pinned.value || saving.value) return;
  saving.value = true;
  failed.value = false;
  try {
    await announcements.markRead(pinned.value.id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) await announcements.load();
    failed.value = Boolean(pinned.value);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <dialog ref="dialog" class="pinned-notice" aria-label="置顶公告" @cancel.prevent>
    <template v-if="pinned">
      <div class="pinned-notice__body" tabindex="0" role="region" aria-label="公告正文">
        <AnnouncementArticle ref="article" :key="pinned.id" :item="pinned" />
      </div>
      <footer class="pinned-notice__actions">
        <span v-if="failed" role="alert">未能标记已读，请重试。</span>
        <button
          class="study-button study-button--primary"
          type="button"
          :disabled="saving"
          @click="confirm"
        >
          {{ saving ? '保存中…' : '我知道了' }}
        </button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
:global(html:has(.pinned-notice[open])) {
  overflow: hidden;
}

.pinned-notice {
  width: min(596px, calc(100vw - 32px));
  max-height: 82dvh;
  padding: 0;
  border: none;
  border-radius: 18px;
  color: var(--ink);
  background: white;
}

.pinned-notice[open] {
  display: flex;
  flex-direction: column;
}

.pinned-notice::backdrop {
  background: rgb(14 27 55 / 40%);
}

.pinned-notice__body {
  overflow: auto;
  overscroll-behavior: contain;
  padding: clamp(20px, 4vw, 34px);
}

.pinned-notice__body:focus-visible {
  outline: 2px solid #89a9ef;
  outline-offset: -3px;
  border-radius: 16px 16px 0 0;
}

.pinned-notice__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
  padding: 16px clamp(20px, 4vw, 34px);
  border-top: 1px solid var(--line);
  font-size: 14px;
  color: #b42332;
}
</style>
