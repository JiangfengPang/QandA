<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { Circle, CircleCheck, ShieldCheck } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElDrawer } from 'element-plus/es/components/drawer/index';
import { ElInput } from 'element-plus/es/components/input/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { useAuthStore } from '../../stores/auth';

const open = defineModel<boolean>({ required: true });
const auth = useAuthStore();
const current = useTemplateRef('current');
const password = useTemplateRef('password');
const confirmation = useTemplateRef('confirmation');
const oldPassword = shallowRef('');
const newPassword = shallowRef('');
const confirmed = shallowRef('');
const error = shallowRef('');
const saving = shallowRef(false);
const mismatch = computed(() => Boolean(confirmed.value && newPassword.value !== confirmed.value));
const rules = computed(() => {
  const value = newPassword.value;
  const categories = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(rule => rule.test(value)).length;
  return [
    { met: value.length >= 12 && value.length <= 100, label: '长度为 12 至 100 位' },
    { met: categories >= 3, label: '大写字母、小写字母、数字和特殊字符至少包含三类' },
    { met: Boolean(value && oldPassword.value && value !== oldPassword.value), label: '与当前密码不同' }
  ];
});

function clear() {
  oldPassword.value = newPassword.value = confirmed.value = error.value = '';
}

function reset() {
  clear();
  current.value?.focus();
}

async function submit() {
  if (saving.value) return;
  if (!oldPassword.value) {
    error.value = '请输入当前密码';
    return current.value?.focus();
  }
  if (!rules.value.every(rule => rule.met)) {
    error.value = '新密码还未满足下方要求';
    return password.value?.focus();
  }
  if (!confirmed.value || mismatch.value) {
    error.value = confirmed.value ? '' : '请再次输入新密码';
    return confirmation.value?.focus();
  }
  saving.value = true;
  error.value = '';
  try {
    await auth.changePassword(oldPassword.value, newPassword.value);
    clear();
    ElMessage.success('密码已修改，其他设备需重新登录');
    open.value = false;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '修改失败，请稍后重试';
  } finally {
    saving.value = false;
  }
}
onBeforeRouteLeave(() => !saving.value);
onBeforeRouteUpdate(() => !saving.value);
</script>

<template>
  <ElDrawer v-model="open" title="修改密码" size="474px" append-to-body destroy-on-close
    :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving"
    @opened="current?.focus()" @closed="clear">
    <form id="password-form" class="password-form" @submit.prevent="submit" @input="error = ''">
      <div class="account-hint">
        <ShieldCheck :size="18" />
        <span>为 <strong>{{ auth.user?.username }}</strong> 修改密码后，其他设备需重新登录。</span>
      </div>
      <input type="hidden" autocomplete="username" :value="auth.user?.username" />
      <div class="password-field">
        <label for="current-password">当前密码</label>
        <ElInput id="current-password" ref="current" v-model="oldPassword" type="password" show-password
          autocomplete="current-password" :disabled="saving" placeholder="请输入当前密码" />
      </div>
      <div class="password-field">
        <label for="new-password">新密码</label>
        <ElInput id="new-password" ref="password" v-model="newPassword" type="password" show-password
          autocomplete="new-password" :disabled="saving" aria-describedby="password-rules" placeholder="请输入新密码" />
        <ul id="password-rules">
          <li v-for="rule in rules" :key="rule.label" :class="{ met: rule.met }">
            <component :is="rule.met ? CircleCheck : Circle" :size="14" :aria-label="rule.met ? '已满足' : '未满足'" />
            {{ rule.label }}
          </li>
        </ul>
      </div>
      <div class="password-field">
        <label for="confirm-password">确认新密码</label>
        <ElInput id="confirm-password" ref="confirmation" v-model="confirmed" type="password" show-password
          autocomplete="new-password" :disabled="saving" placeholder="请再次输入新密码" />
        <span v-if="mismatch" class="warning" role="status">两次输入的新密码不一致</span>
      </div>
      <div v-if="error" class="warning" role="alert">{{ error }}</div>
    </form>
    <template #footer>
      <div class="password-actions">
        <ElButton text :disabled="saving || (!oldPassword && !newPassword && !confirmed)" @click="reset">清空</ElButton>
        <ElButton :disabled="saving" @click="open = false">取消</ElButton>
        <ElButton form="password-form" native-type="submit" type="primary" :loading="saving">保存新密码</ElButton>
      </div>
    </template>
  </ElDrawer>
</template>

<style scoped>
.password-form { display: grid; gap: 23px; font-size: 14px; }
.password-field { display: grid; gap: 8px; }
.password-field label { color: var(--ink); font-weight: 550; }
.password-field ul { padding: 0; list-style: none; margin: 3px 0 0; display: grid; gap: 6px; }
.password-field li, .account-hint {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
.password-field li svg { margin-top: 3px; }
.password-field .met { color: var(--green); }
.account-hint { background: var(--subtle); padding: 14px 15px; border-radius: 9px; color: #405570; overflow-wrap: anywhere; }
.account-hint svg { margin-top: 1px; color: var(--blue); }
.password-actions { display: flex; align-items: center; }
.password-actions > :first-child { margin-right: auto; }
.warning { color: var(--danger); font-size: 13px; }
</style>
