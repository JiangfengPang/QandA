<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import { supportsAnswerSwitch } from '../utils/answerHaptics';
import { useRouter } from 'vue-router';
import { ChevronRight, Info, LogOut, PencilLine } from '@lucide/vue';
import { showConfirmDialog, showDialog, showToast } from 'vant';
import ProfileEditor from '../components/profile/ProfileEditor.vue';
import AccountSecurity from '../components/profile/AccountSecurity.vue';
import SpeechVoiceDialog from '../components/SpeechVoiceDialog.vue';
import { useAuthStore, type UserPreferences } from '../stores/auth';
import {
  canUseSpeechSynthesis,
  compactBrowserSpeechVoiceOptions,
  type SpeechVoiceOption
} from '../utils/pronunciation';
import '../styles/mine.css';

const router = useRouter();
const auth = useAuthStore();
const avatarFailed = shallowRef(false);
const showProfile = shallowRef(false);
const showVoice = shallowRef(false);
const saving = shallowRef(false);
const busy = computed(() => saving.value || auth.loading);
const voices = shallowRef<SpeechVoiceOption[]>([]);

const switches = [
  { key: 'autoShowExplanation', label: '答题后自动显示解析' },
  { key: 'autoAddWrong', label: '答错后自动加入错题本' },
  { key: 'autoAdvanceOnCorrect', label: '答对后自动进入下一题' },
  { key: 'showQuestionOverview', label: '练习时显示答题卡' },
  { key: 'answerHaptics', label: '答题触感反馈' }
] as const;
const visibleSwitches = switches.filter(row => !supportsAnswerSwitch || row.key !== 'answerHaptics');
const sizes = [
  { value: 'small', label: '小' },
  { value: 'standard', label: '标准' },
  { value: 'large', label: '大' }
] as const;

const appVersion = __QANDA_APP_VERSION__.replace(/^(\d+\.\d+)\.0$/, '$1');
const preferences = computed(() => auth.user?.preferences);
const avatarText = computed(() => Array.from(auth.user?.nickname || 'Q')[0].toUpperCase());
const createdDate = computed(() => {
  if (!auth.user?.createdAt) return '';
  const date = new Date(auth.user.createdAt);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' }).format(date);
});
const voiceLabel = computed(() => {
  if (!canUseSpeechSynthesis()) return '浏览器不支持';
  const selected = preferences.value?.speechVoiceKey;
  if (!selected) return '自动推荐';
  return voices.value.find(voice => voice.key === selected)?.name || '当前设备不可用';
});

function refreshVoices() {
  voices.value = compactBrowserSpeechVoiceOptions('en-US', preferences.value?.speechVoiceKey, 3);
}

onMounted(() => {
  void auth.fetchMe(true).catch(() => showToast('无法刷新个人资料，请稍后重试。'));
  window.speechSynthesis?.addEventListener('voiceschanged', refreshVoices);
});

watch(() => preferences.value?.speechVoiceKey, refreshVoices, { immediate: true });
watch(() => auth.user?.avatarUrl, () => { avatarFailed.value = false; });

onBeforeUnmount(() => window.speechSynthesis?.removeEventListener('voiceschanged', refreshVoices));

async function updatePreferences(changes: Partial<UserPreferences>) {
  if (busy.value) return;
  saving.value = true;
  try {
    await auth.updatePreferences(changes);
    showToast('偏好已保存');
  } catch (cause) {
    showToast({ type: 'fail', message: cause instanceof Error ? cause.message : '偏好保存失败，请重试。' });
  } finally {
    saving.value = false;
  }
}

function about() {
  void showDialog({
    title: `关于 QandA v${appVersion}`,
    message: 'QandA 提供课程题库、错题复习和学习统计。登录同一账号，可以在电脑和手机上继续练习。',
    confirmButtonText: '知道了'
  });
}

async function logout() {
  try {
    await showConfirmDialog({
      title: '退出登录',
      message: '确定退出当前账号吗？',
      confirmButtonText: '退出登录',
      confirmButtonColor: '#bd3b3b',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  await auth.logout();
  await router.replace('/login');
}
</script>

<template>
  <section class="study-page settings">
    <header class="study-heading"><h1>个人设置</h1></header>
    <div class="settings-columns">
      <div class="settings-account">
        <div class="settings-profile">
          <button type="button" class="settings-avatar" aria-label="更换头像" :disabled="busy" @click="showProfile = true">
            <img
              v-if="auth.user?.avatarUrl && !avatarFailed"
              :src="auth.user.avatarUrl"
              width="76"
              height="76"
              alt=""
              @error="avatarFailed = true"
            />
            <span v-else>{{ avatarText }}</span>
          </button>
          <div class="settings-identity">
            <h2>{{ auth.user?.nickname || '用户' }}</h2>
            <p v-if="createdDate">{{ createdDate }} 加入</p>
          </div>
          <button type="button" class="settings-inline" :disabled="busy" @click="showProfile = true">
            <PencilLine aria-hidden="true" :size="16" />编辑资料
          </button>
        </div>
        <AccountSecurity :disabled="busy" />
      </div>

      <section v-if="preferences" class="settings-prefs" :aria-busy="saving">
        <h2>练习偏好</h2>
        <button
          v-for="item in visibleSwitches"
          :key="item.key"
          class="settings-row"
          role="switch"
          :aria-checked="preferences[item.key]"
          :aria-disabled="busy"
          type="button"
          @click="updatePreferences({ [item.key]: !preferences[item.key] })"
        >
          <span>{{ item.label }}</span>
          <span class="settings-switch" aria-hidden="true"></span>
        </button>

        <label v-if="supportsAnswerSwitch" class="settings-row">
          <span>答题触感反馈</span>
          <input type="checkbox" switch :checked="preferences.answerHaptics" :disabled="busy"
            @change="updatePreferences({ answerHaptics: !preferences.answerHaptics })" />
        </label>

        <div class="settings-row">
          <span id="question-size-heading">题目字号</span>
          <div class="settings-sizes" role="group" aria-labelledby="question-size-heading">
            <button
              v-for="size in sizes"
              :key="size.value"
              :aria-pressed="preferences.questionFontSize === size.value"
              :aria-disabled="busy"
              type="button"
              @click="preferences.questionFontSize !== size.value && updatePreferences({ questionFontSize: size.value })"
            >{{ size.label }}</button>
          </div>
        </div>
        <button type="button" class="settings-row" :disabled="busy" @click="showVoice = true">
          <span>发音音色</span>
          <span class="settings-secondary">{{ voiceLabel }}</span>
          <ChevronRight :size="17" aria-hidden="true" />
        </button>
      </section>
    </div>

    <footer class="settings-foot">
      <button type="button" @click="about">
        <Info :size="17" aria-hidden="true" />
        关于 QandA v{{ appVersion }}
      </button>
      <button type="button" class="settings-logout" :disabled="busy" @click="logout">
        <LogOut :size="17" aria-hidden="true" />退出登录
      </button>
    </footer>

    <ProfileEditor v-if="showProfile" @close="showProfile = false" />
    <SpeechVoiceDialog v-if="showVoice" :voices="voices" @close="showVoice = false" />
  </section>
</template>
