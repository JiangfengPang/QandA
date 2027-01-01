<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { X } from '@lucide/vue';

const { title, pending, confirmText = '保存' } = defineProps<{
  title: string;
  pending?: boolean;
  confirmText?: string;
}>();

const emit = defineEmits<{ close: []; confirm: [] }>();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog
    ref="dialog"
    class="settings-dialog"
    aria-labelledby="settings-title"
    @cancel.prevent="!pending && emit('close')"
  >
    <form novalidate @submit.prevent="!pending && emit('confirm')">
      <header>
        <h2 id="settings-title">{{ title }}</h2>
        <button type="button" class="settings-icon" aria-label="关闭" :disabled="pending" @click="emit('close')">
          <X aria-hidden="true" :size="20" />
        </button>
      </header>
      <div class="settings-dialog-body">
        <slot />
      </div>
      <footer>
        <button class="study-button" :disabled="pending" type="button" @click="emit('close')">取消</button>
        <button class="study-button study-button--primary" :disabled="pending" type="submit">
          <van-loading v-if="pending" size="16" color="currentColor" />
          {{ pending ? '处理中…' : confirmText }}
        </button>
      </footer>
    </form>
  </dialog>
</template>
