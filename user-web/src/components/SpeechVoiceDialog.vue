<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Volume2 } from '@lucide/vue';
import { showToast } from 'vant';
import { useAuthStore } from '../stores/auth';
import {
  canUseSpeechSynthesis,
  setPreferredSpeechVoiceKey,
  speakWithBrowser,
  type SpeechVoiceOption
} from '../utils/pronunciation';
import SettingsDialog from './profile/SettingsDialog.vue';

const { voices } = defineProps<{ voices: SpeechVoiceOption[] }>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore();
const savedKey = auth.user?.preferences.speechVoiceKey || '';
const key = shallowRef(savedKey);
const supported = canUseSpeechSynthesis();
const saving = shallowRef(false);
const error = shallowRef('');
const selected = computed(() => voices.find(voice => voice.key === key.value));

function preview() {
  setPreferredSpeechVoiceKey(key.value);
  try {
    speakWithBrowser('aspiration', selected.value?.lang || 'en-US');
  } finally {
    setPreferredSpeechVoiceKey(savedKey);
  }
}

async function save() {
  saving.value = true;
  try {
    await auth.updatePreferences({ speechVoiceKey: key.value });
    if (supported) speakWithBrowser('aspiration', selected.value?.lang || 'en-US');
    emit('close');
    showToast('发音音色已保存');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '音色保存失败，请重试。';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <SettingsDialog title="发音音色" :pending="saving" @close="emit('close')" @confirm="save">
    <p v-if="!supported">当前浏览器暂不支持语音合成。</p>
    <p v-else>用于朗读英文填空题的答案。可用音色因设备而异。</p>
    <fieldset class="settings-voices" :disabled="saving">
      <legend>选择音色</legend>
      <label>
        <input v-model="key" type="radio" name="voice" value="" />
        自动推荐
      </label>
      <label v-for="voice in voices" :key="voice.key">
        <input v-model="key" type="radio" name="voice" :value="voice.key" />
        {{ voice.name }}
        <small>{{ voice.lang }}{{ voice.localService ? ' · 本机' : '' }}</small>
      </label>
      <label v-if="savedKey && !voices.some(voice => voice.key === savedKey)">
        <input v-model="key" type="radio" name="voice" :value="savedKey" disabled />
        已选音色在此设备上不可用
      </label>
    </fieldset>
    <button type="button" class="settings-inline" :disabled="!supported || saving" @click="preview">
      <Volume2 :size="18" aria-hidden="true" />
      试听当前音色
    </button>
    <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
  </SettingsDialog>
</template>
