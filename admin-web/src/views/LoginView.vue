<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from '@lucide/vue';
import studyWindow from '../../../user-web/public/assets/study/window.webp';
import { useAuthStore } from '../stores/auth';
import { links } from '../components/admin/navigation';

const username = shallowRef('');
const password = shallowRef('');
const visible = shallowRef(false);
const caps = shallowRef(false);
const pending = shallowRef(false);
const error = shallowRef('');
const account = useTemplateRef('account');
const secret = useTemplateRef('secret');
const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

function checkCaps(event: KeyboardEvent) {
  caps.value = event.getModifierState('CapsLock');
}
async function submit() {
  if (pending.value) return;
  if (!username.value.trim() || !password.value) {
    const missing = !username.value.trim();
    error.value = missing ? '请输入管理员账号' : '请输入密码';
    (missing ? account : secret).value?.focus();
    return;
  }
  pending.value = true;
  error.value = '';
  try {
    await auth.login(username.value.trim(), password.value);
    const target = route.query.redirect || route.query.workspace;
    const internal = typeof target === 'string' && links.some(link => target === link.path || target.startsWith(link.path + '?'));
    await router.replace(internal ? target : '/dashboard');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '登录失败，请稍后再试';
    secret.value?.focus();
    secret.value?.select();
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <main class="signin">
    <div class="art"><img :src="studyWindow" alt="" /></div>
    <section>
      <div class="identity"><img src="/study-book.svg" width="34" alt=""/>QandA<span>管理端</span></div>
      <form @submit.prevent="submit" @input="error = ''">
        <h1>管理员登录</h1>
        <p>登录后管理题库、公告和用户。</p>
        <label for="account">管理员账号</label>
        <div class="field">
          <UserRound :size="18" />
          <input ref="account" id="account" v-model="username" name="username" autocomplete="username" autofocus
            placeholder="请输入管理员账号" :readonly="pending" autocapitalize="none" spellcheck="false" />
        </div>
        <label for="password">密码</label>
        <div class="field">
          <LockKeyhole :size="18" />
          <input ref="secret" id="password" v-model="password" name="password" autocomplete="current-password"
            :type="visible ? 'text' : 'password'" :readonly="pending" placeholder="请输入密码"
            @keydown="checkCaps" @keyup="checkCaps" @blur="caps = false" />
          <button type="button" class="admin-icon" :aria-label="visible ? '隐藏密码' : '显示密码'"
            :aria-pressed="visible" @mousedown.prevent @click="visible = !visible">
            <component :is="visible ? EyeOff : Eye" :size="18"/>
          </button>
        </div>
        <div class="feedback" aria-live="polite">
          <span v-if="error" role="alert">{{ error }}</span>
          <span v-else-if="caps">大写锁定已开启</span>
        </div>
        <button class="submit admin-btn primary" :disabled="pending" type="submit">
          {{ pending ? '正在登录' : '登录' }} <LoaderCircle v-if="pending" class="spin" :size="17"/><ArrowRight v-else :size="18"/>
        </button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.signin { height: 100dvh; display: grid; grid-template-columns: min(52vw,88vh) 1fr; background: white; overflow: auto; }
.art { min-height: 540px; position: relative; overflow: hidden; background: var(--subtle); }
.art img { width: 100%; height: 100%; object-fit: cover; position: absolute; inset: 0; }
section { position: relative; display: grid; place-items: center; padding: 118px 40px 100px; }
.identity {
  position: absolute; top: clamp(28px,6vh,64px); left: clamp(38px,4.4vw,96px);
  font-weight: 760; font-size: 25px; letter-spacing: -1.2px; display: flex; gap: 11px; align-items: center;
}
.identity span { font-size: 14px; font-weight: 540; color: var(--muted); letter-spacing: 0; margin-top: 4px; }
form { width: min(100%,390px); }
h1 { font-size: 32px; font-weight: 660; letter-spacing: -.8px; margin: 0; }
p { font-size: 15px; margin: 7px 0 35px; color: var(--muted); }
label { font-weight: 550; margin: 21px 0 9px; display: block; }
.field { display: flex; align-items: center; gap: 11px; height: 49px; padding: 0 8px 0 15px; border: 1px solid #d5dfed; border-radius: 10px; color: #7789a3; }
.field:focus-within { color: var(--blue); border-color: var(--blue); box-shadow: 0 0 0 3px var(--soft); }
input { flex: 1; min-width: 0; height: 100%; font-size: 15px; border: 0; outline: none; background: transparent; color: var(--ink); }
input::placeholder { color: #8b99ac; }
.feedback { color: #a46020; font-size: 13px; padding: 7px 0; min-height: 37px; }
[role=alert] { color: var(--danger); }
.submit { width: 100%; height: 48px; font-size: 16px; border-radius: 10px; gap: 10px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media(max-width: 820px) { .art { display: none; } .signin { grid-template-columns: 1fr; } }
</style>
