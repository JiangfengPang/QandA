<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { Dices, X } from '@lucide/vue';
import { showToast } from 'vant';
import { useAuthStore } from '../../stores/auth';
import { createRandomNickname, nicknamePolicyMessage, normalizeNickname } from '../../utils/nicknamePolicy';
import SettingsDialog from './SettingsDialog.vue';

const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore();
const avatarFile = useTemplateRef<HTMLInputElement>('avatarFile');
const nameField = useTemplateRef<HTMLInputElement>('nameField');
const nickname = shallowRef(auth.user?.nickname || '');
const avatar = shallowRef(auth.user?.avatarUrl || '');
const avatarFailed = shallowRef(false);
const resizing = shallowRef(false);
const saving = shallowRef(false);
const error = shallowRef('');
const previewText = computed(() => Array.from(nickname.value.trim() || 'Q')[0].toUpperCase());

async function selectAvatar() {
  const file = avatarFile.value?.files?.[0];
  if (!file) return;
  if (avatarFile.value) avatarFile.value.value = '';
  if (!/^image\/(png|jpe?g|webp)$/i.test(file.type) || file.size > 5 * 1024 * 1024) {
    error.value = '请选择 5 MB 以内的 JPG、PNG 或 WebP 图片。';
    return;
  }
  resizing.value = true;
  error.value = '';
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 320, 320);
    context.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2, size, size, 0, 0, 320, 320);
    avatar.value = canvas.toDataURL('image/jpeg', 0.86);
    avatarFailed.value = false;
  } catch {
    error.value = '无法读取这张图片，请换一张重试。';
  } finally {
    URL.revokeObjectURL(image.src);
    resizing.value = false;
  }
}

async function saveProfile() {
  const name = normalizeNickname(nickname.value);
  error.value = nicknamePolicyMessage(name, '请输入昵称');
  if (error.value) {
    nameField.value?.focus();
    return;
  }
  saving.value = true;
  try {
    await auth.updateProfile({ nickname: name, avatarUrl: avatar.value || null });
    emit('close');
    showToast('资料已更新');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '保存失败，请重试。';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <SettingsDialog title="编辑资料" :pending="saving || resizing" @close="emit('close')" @confirm="saveProfile">
    <div class="settings-preview">
      <span class="settings-avatar">
        <img v-if="avatar && !avatarFailed" :src="avatar" alt="头像预览" width="76" height="76" @error="avatarFailed = true" />
        <span v-else>{{ previewText }}</span>
      </span>
      <div>
        <input ref="avatarFile" hidden type="file" accept="image/png,image/jpeg,image/webp" @change="selectAvatar" />
        <button class="settings-inline" type="button" :disabled="saving || resizing" @click="avatarFile?.click()">更换头像</button>
        <button v-if="avatar" class="settings-inline" type="button" :disabled="saving || resizing" @click="avatar = ''">恢复默认</button>
        <p>JPG、PNG 或 WebP，最大 5 MB</p>
      </div>
    </div>
    <div class="settings-field">
      <label for="profile-name">昵称</label>
      <div class="settings-input">
        <input id="profile-name" ref="nameField" v-model="nickname" name="nickname" autocomplete="nickname" :disabled="saving" placeholder="输入 2–16 个字符…" @input="error = ''" />
        <button v-if="nickname" class="settings-icon" type="button" :disabled="saving" aria-label="清空昵称" @click="nickname = ''; nameField?.focus()">
          <X aria-hidden="true" :size="16" />
        </button>
        <button type="button" class="settings-inline" :disabled="saving" @click="nickname = createRandomNickname(); error = ''">
          <Dices :size="17" aria-hidden="true" />随机
        </button>
      </div>
    </div>
    <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
  </SettingsDialog>
</template>
