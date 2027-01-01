<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, shallowRef } from 'vue';
import { ChevronRight, Eye, EyeOff, KeyRound, Mail } from '@lucide/vue';
import { showToast } from 'vant';
import { api } from '../../api/request';
import { useAuthStore } from '../../stores/auth';
import { isQqEmail, normalizeEmail } from '../../utils/email';
import { passwordPolicyMessage } from '../../utils/passwordPolicy';
import SettingsDialog from './SettingsDialog.vue';

type CodeType = 'current' | 'new' | 'password';
type Dialog = 'email' | 'verify' | 'reset';
const auth = useAuthStore();
const { disabled } = defineProps<{ disabled: boolean }>();
const step = shallowRef<Dialog | null>(null);
const saving = shallowRef(false);
const sending = shallowRef<CodeType | null>(null);
const email = shallowRef('');
const codes = reactive({ current: '', new: '', password: '' });
const passwords = reactive({ next: '', confirm: '' });
const visible = reactive({ next: false, confirm: false });
const error = shallowRef('');
const notice = shallowRef('');
const deadlines = reactive({ current: 0, new: 0, password: 0 });
const now = shallowRef(Date.now());
const endpoints = { current: '/auth/email/code/current', new: '/auth/email/code/new', password: '/auth/password/code' };
const passwordFields = [{ key: 'next', label: '新密码' }, { key: 'confirm', label: '确认新密码' }] as const;
let clock: number | undefined;

const maskedEmail = computed(() => {
  const [name, domain] = (auth.user?.email || '').split('@');
  return name && domain ? `${name.slice(0, 2)}***@${domain}` : '';
});
const emailAction = computed(() => maskedEmail.value ? '更换邮箱' : '绑定邮箱');
const codeFields = computed(() => {
  if (step.value === 'verify') return [{ key: 'password', label: '邮箱验证码' }] as const;
  if (step.value !== 'email') return [];
  const fields = [{ key: 'new', label: maskedEmail.value ? '新邮箱验证码' : '邮箱验证码' } as const];
  return maskedEmail.value ? [{ key: 'current', label: '当前邮箱验证码' } as const, ...fields] : fields;
});

function changeDialog(dialog: Dialog | null) {
  step.value = dialog;
  email.value = '';
  codes.current = codes.new = codes.password = '';
  passwords.next = passwords.confirm = '';
  visible.next = visible.confirm = false;
  error.value = notice.value = '';
}

function remaining(key: CodeType) {
  return Math.max(0, Math.ceil((deadlines[key] - now.value) / 1000));
}

function updateCountdown() {
  now.value = Date.now();
  if (clock !== undefined && Object.values(deadlines).every(end => end <= now.value)) {
    window.clearInterval(clock);
    clock = undefined;
  }
}

onBeforeUnmount(() => window.clearInterval(clock));

function warn(field: string, message: string) {
  error.value = message;
  document.getElementById(field)?.focus();
}

function validateEmail() {
  const next = normalizeEmail(email.value);
  if (!isQqEmail(next)) warn('security-email', '请输入有效的 QQ 邮箱。');
  else if (next === normalizeEmail(auth.user?.email || '')) warn('security-email', '新邮箱需要与当前邮箱不同。');
  return !error.value;
}

async function requestCode(key: CodeType) {
  if (sending.value || remaining(key)) return;
  error.value = notice.value = '';
  if (key === 'new' && !validateEmail()) return;
  sending.value = key;
  try {
    const body = key === 'new' ? { email: normalizeEmail(email.value) } : {};
    const response = await api.post<{ message?: string; devCode?: string }>(endpoints[key], body);
    notice.value = response.devCode ? `开发验证码 ${response.devCode}` : response.message || '验证码已发送，请查收邮件。';
    deadlines[key] = Date.now() + 60_000;
    updateCountdown();
    clock ??= window.setInterval(updateCountdown, 1000);
    document.getElementById(`code-${key}`)?.focus();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '验证码发送失败，请重试。';
  } finally {
    sending.value = null;
  }
}

async function saveSecurity() {
  error.value = notice.value = '';
  if (step.value === 'email' && !validateEmail()) return;
  for (const { key, label } of codeFields.value) {
    if (codes[key].trim().length < 4) return warn(`code-${key}`, `请输入有效的${label}。`);
  }
  if (step.value === 'reset') {
    const issue = passwordPolicyMessage(passwords.next, '新密码');
    if (issue) return warn('password-next', issue);
    if (passwords.next !== passwords.confirm) return warn('password-confirm', '两次输入的密码不一致。');
  }

  saving.value = true;
  try {
    if (step.value === 'verify') {
      await api.post('/auth/password/code/verify', { code: codes.password.trim() });
      step.value = 'reset';
      await nextTick();
      document.getElementById('password-next')?.focus();
      return;
    }
    if (step.value === 'email') {
      await auth.bindEmail({
        email: normalizeEmail(email.value),
        oldCode: codes.current.trim() || undefined,
        newCode: codes.new.trim()
      });
      showToast('邮箱已保存');
    } else {
      await auth.changePassword(passwords.next, codes.password.trim());
      showToast('密码已修改');
    }
    changeDialog(null);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '提交失败，请稍后重试。';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="settings-security">
    <h2>账号安全</h2>
    <button type="button" class="settings-row" :disabled="disabled" @click="changeDialog('email')">
      <Mail :size="18" aria-hidden="true" />
      <span>{{ emailAction }}</span>
      <span class="settings-secondary">{{ maskedEmail || '未绑定' }}</span>
      <ChevronRight :size="17" aria-hidden="true" />
    </button>
    <button type="button" class="settings-row" :disabled="disabled" @click="changeDialog(maskedEmail ? 'verify' : 'email')">
      <KeyRound :size="18" aria-hidden="true" />
      <span>修改密码</span>
      <span v-if="!maskedEmail" class="settings-secondary">需先绑定邮箱</span>
      <ChevronRight :size="17" aria-hidden="true" />
    </button>
  </section>

  <SettingsDialog
    v-if="step"
    :title="step === 'email' ? emailAction : '修改密码'"
    :pending="saving || Boolean(sending)"
    :confirm-text="step === 'verify' ? '下一步' : '保存'"
    @close="changeDialog(null)"
    @confirm="saveSecurity"
  >
    <p v-if="step === 'reset'">密码至少 8 位，需包含大写字母、小写字母、数字和特殊字符中的至少三类。</p>
    <p v-else-if="maskedEmail">当前邮箱为 {{ maskedEmail }}</p>

    <template v-for="{ key, label } in codeFields" :key="key">
      <div v-if="key === 'new'" class="settings-field">
        <label for="security-email">{{ maskedEmail ? '新 QQ 邮箱' : 'QQ 邮箱' }}</label>
        <div class="settings-input">
          <input
            id="security-email"
            v-model="email"
            type="email"
            name="email"
            autocomplete="email"
            spellcheck="false"
            placeholder="例如 12345@qq.com…"
            :readonly="saving || Boolean(sending)"
            @input="error = ''; notice = ''; codes.new = ''"
          />
        </div>
      </div>
      <div class="settings-field">
        <label :for="`code-${key}`">{{ label }}</label>
        <div class="settings-input">
          <input
            :id="`code-${key}`"
            v-model="codes[key]"
            :name="`code-${key}`"
            autocomplete="one-time-code"
            spellcheck="false"
            maxlength="12"
            inputmode="numeric"
            placeholder="输入验证码…"
            :readonly="saving"
            @input="error = ''"
          />
          <button
            type="button"
            class="settings-inline"
            :disabled="Boolean(sending) || saving || remaining(key) > 0"
            @click="requestCode(key)"
          >
            {{ sending === key ? '发送中…' : remaining(key) ? `${remaining(key)} 秒后重发` : '发送验证码' }}
          </button>
        </div>
      </div>
    </template>

    <template v-if="step === 'reset'">
      <div v-for="{ key, label } in passwordFields" :key="key" class="settings-field">
        <label :for="`password-${key}`">{{ label }}</label>
        <div class="settings-input">
          <input
            :id="`password-${key}`"
            v-model="passwords[key]"
            :name="`password-${key}`"
            :type="visible[key] ? 'text' : 'password'"
            :readonly="saving"
            autocomplete="new-password"
            @input="error = ''"
          />
          <button type="button" class="settings-icon" :aria-label="`${visible[key] ? '隐藏' : '显示'}${label}`" @click="visible[key] = !visible[key]">
            <component :is="visible[key] ? EyeOff : Eye" :size="18" aria-hidden="true" />
          </button>
        </div>
      </div>
    </template>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
  </SettingsDialog>
</template>
