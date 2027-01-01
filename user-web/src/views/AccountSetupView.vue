<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, shallowRef, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { Shuffle } from '@lucide/vue';
import { showToast } from 'vant';
import { api } from '../api/request';
import AccessField from '../components/AccessField.vue';
import { useAuthStore } from '../stores/auth';
import { isQqEmail, normalizeEmail } from '../utils/email';
import { createRandomNickname, nicknamePolicyMessage, normalizeNickname } from '../utils/nicknamePolicy';
import { passwordPolicyMessage } from '../utils/passwordPolicy';

const { register } = defineProps<{ register: boolean }>();
const auth = useAuthStore();
const router = useRouter();
const form = useTemplateRef('form');
const email = shallowRef('');
const nickname = shallowRef('');
const password = shallowRef('');
const confirmPassword = shallowRef('');
const code = shallowRef('');
const errors = reactive({ nickname: '', email: '', code: '', password: '', confirm: '', form: '' });
const passwordLabel = computed(() => register ? '密码' : '新密码');
const sending = shallowRef(false);
const pending = shallowRef(false);
const codeHint = shallowRef('');
const remaining = shallowRef(0);
let timer: number | undefined;

function countdown() {
  const deadline = Date.now() + 60000;
  remaining.value = 60;
  timer = window.setInterval(() => {
    remaining.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (!remaining.value) window.clearInterval(timer);
  }, 1000);
}

onBeforeUnmount(() => window.clearInterval(timer));

function fillNickname() {
  nickname.value = createRandomNickname();
  errors.nickname = '';
}

function changeEmail() {
  errors.email = '';
  codeHint.value = '';
  code.value = '';
}

async function focusError() {
  await nextTick();
  form.value?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
}

async function sendCode() {
  if (sending.value || remaining.value || pending.value) return;
  if (!isQqEmail(email.value)) {
    errors.email = '请输入正确的 QQ 邮箱';
    form.value?.querySelector<HTMLInputElement>('#email')?.focus();
    return;
  }

  const address = normalizeEmail(email.value);
  sending.value = true;
  codeHint.value = '';
  errors.code = '';
  errors.form = '';
  try {
    const data = await api.post<{ devCode?: string; message?: string }>(
      register ? '/auth/register/code' : '/auth/password-reset/request',
      register ? { email: address } : { account: address }
    );
    if (normalizeEmail(email.value) !== address || !form.value) return;
    codeHint.value = data.devCode ? '本地验证码 ' + data.devCode : data.message || '验证码已发送，请查收邮件';
    countdown();
    form.value.querySelector<HTMLInputElement>('#code')?.focus();
  } catch (cause) {
    errors.code = cause instanceof Error ? cause.message : '验证码发送失败，请重试';
  } finally {
    sending.value = false;
  }
}

async function submit() {
  if (pending.value || sending.value) return;
  errors.form = '';
  errors.nickname = register ? nicknamePolicyMessage(nickname.value) : '';
  errors.email = isQqEmail(email.value) ? '' : '请输入正确的 QQ 邮箱';
  errors.code = code.value.trim() ? '' : '请输入邮箱验证码';
  errors.password = passwordPolicyMessage(password.value, passwordLabel.value);
  errors.confirm = password.value === confirmPassword.value ? '' : '两次输入的密码不一致';
  if (Object.values(errors).some(Boolean)) return focusError();

  const address = normalizeEmail(email.value);
  pending.value = true;
  try {
    if (register) {
      await auth.register({
        nickname: normalizeNickname(nickname.value),
        email: address,
        code: code.value.trim(),
        password: password.value
      });
      await router.replace('/');
    } else {
      await api.post('/auth/password-reset/confirm', {
        account: address, code: code.value.trim(), newPassword: password.value
      });
      showToast({ type: 'success', message: '密码已重置，请重新登录' });
      await router.replace('/login');
    }
  } catch (cause) {
    errors.form = cause instanceof Error ? cause.message : '提交失败，请重试';
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section class="access-form account-setup">
    <header><h1>{{ register ? '创建账号' : '找回密码' }}</h1></header>
    <form ref="form" novalidate @submit.prevent="submit" @input="errors.form = ''">
      <AccessField
        v-if="register" v-model="nickname" kind="nickname" label="昵称" name="nickname" autocomplete="nickname"
        placeholder="2 至 16 个字符…" :error="errors.nickname" @update:model-value="errors.nickname = ''"
      >
        <button class="field-action" type="button" @click="fillNickname">
          <Shuffle :size="15" aria-hidden="true" />随机
        </button>
      </AccessField>
      <AccessField
        v-model="email" name="email" autocomplete="email" kind="email" label="QQ 邮箱"
        placeholder="请输入 QQ 邮箱…" :error="errors.email" @update:model-value="changeEmail"
      />
      <AccessField
        v-model="code" name="code" autocomplete="one-time-code" kind="code" label="邮箱验证码"
        placeholder="请输入验证码…" :hint="codeHint" :error="errors.code" @update:model-value="errors.code = ''"
      >
        <button class="field-action" type="button" :disabled="sending || remaining > 0 || pending" @click="sendCode">
          {{ sending ? '发送中…' : remaining ? remaining + ' 秒后重发' : '发送验证码' }}
        </button>
      </AccessField>
      <AccessField
        v-model="password" :name="register ? 'password' : 'newPassword'" autocomplete="new-password"
        kind="password" :label="passwordLabel" placeholder="至少 8 位…" :error="errors.password"
        hint="大写字母、小写字母、数字和特殊字符中至少使用三类。"
        @update:model-value="errors.password = ''; errors.confirm = ''"
      />
      <AccessField
        v-model="confirmPassword" name="confirmPassword" autocomplete="new-password" kind="password"
        label="确认密码" placeholder="请再次输入密码…" :error="errors.confirm" @update:model-value="errors.confirm = ''"
      />
      <p v-if="errors.form" role="alert" class="access-error">{{ errors.form }}</p>
      <button class="study-button study-button--primary" type="submit" :disabled="pending || sending">
        <van-loading v-if="pending" type="spinner" color="white" size="18" />
        {{ pending ? '提交中…' : register ? '注册并登录' : '重置密码' }}
      </button>
    </form>
    <p class="access-secondary">
      <template v-if="register">已有账号？ </template>
      <RouterLink to="/login">返回登录</RouterLink>
    </p>
  </section>
</template>
