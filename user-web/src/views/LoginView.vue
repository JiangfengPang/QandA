<script setup lang="ts">
import { nextTick, onMounted, shallowRef, useTemplateRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import AccessField from '../components/AccessField.vue';
import { isQqEmail, normalizeEmail } from '../utils/email';

const email = shallowRef('');
const password = shallowRef('');
const loading = shallowRef(false);
const emailError = shallowRef('');
const passwordError = shallowRef('');
const error = shallowRef('');
const form = useTemplateRef('login');
const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

onMounted(() => {
  let maintenance = route.query.maintenance === '1';
  try {
    maintenance ||= window.sessionStorage.getItem('qanda:user-login-disabled') === '1';
    window.sessionStorage.removeItem('qanda:user-login-disabled');
  } catch {
    // The maintenance flag also travels in the URL when session storage is unavailable.
  }
  if (maintenance) error.value = '系统维护中，暂时无法登录，请稍后再试';
});

async function submit() {
  if (loading.value) return;
  error.value = '';
  emailError.value = isQqEmail(email.value) ? '' : '请输入正确的 QQ 邮箱';
  passwordError.value = password.value ? '' : '请输入密码';
  if (emailError.value || passwordError.value) {
    await nextTick();
    form.value?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
    return;
  }

  loading.value = true;
  try {
    await auth.login(normalizeEmail(email.value), password.value);
    await router.replace('/');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '登录失败，请重试';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <section class="access-form">
    <header>
      <h1>欢迎回来</h1>
      <p>登录后，接着上次的进度练习。</p>
    </header>
    <form ref="login" novalidate @submit.prevent="submit" @input="error = ''">
      <AccessField
        v-model="email" name="email" kind="email" label="QQ 邮箱" placeholder="请输入 QQ 邮箱…"
        autocomplete="username" :error="emailError" @update:model-value="emailError = ''"
      />
      <AccessField
        v-model="password" name="password" kind="password" label="密码" placeholder="请输入密码…"
        autocomplete="current-password" :error="passwordError" @update:model-value="passwordError = ''"
      >
        <template #labelAction><RouterLink to="/forgot-password">忘记密码？</RouterLink></template>
      </AccessField>
      <p v-if="error" class="access-error" role="alert">{{ error }}</p>
      <button type="submit" class="study-button study-button--primary" :disabled="loading">
        <van-loading v-if="loading" type="spinner" color="white" size="18" />
        {{ loading ? '正在登录…' : '登录' }}
      </button>
    </form>
    <p class="access-secondary">还没有账号？ <RouterLink to="/register">立即注册</RouterLink></p>
  </section>
</template>
