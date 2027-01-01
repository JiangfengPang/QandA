<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronRight, CircleAlert, KeyRound, CirclePause, RefreshCw, ScrollText, UserRoundX } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { ElSwitch } from 'element-plus/es/components/switch/index';
import PageHeader from '../components/admin/PageHeader.vue';
import PasswordDrawer from '../components/system/PasswordDrawer.vue';
import SystemHealth from '../components/system/SystemHealth.vue';
import { useSystemStatus, type ControlKey } from '../components/system/useSystemStatus';
import { useAuthStore } from '../stores/auth';
import { formatDateTime } from '../utils/date';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const { controls, health, healthError, controlError, checking, busy, saving, refresh, save } = useSystemStatus();
const confirming = shallowRef(false);
const passwordVisible = computed({
  get: () => route.query.tab === 'password',
  set: (open: boolean) => void router.replace({ query: { ...route.query, tab: open ? 'password' : undefined } })
});
const account = computed(() => String(auth.user?.nickname || auth.user?.username || '管理员'));
const switches = [
  {
    key: 'userLoginDisabled',
    name: '登录维护模式',
    icon: UserRoundX,
    description: '开启后，所有答题用户将被强制退出，暂时无法登录或注册。',
    on: '已开启', off: '已关闭',
    enable: '禁止登录', disable: '恢复登录',
    restore: '答题用户将可以重新登录和注册。被强制退出的用户需要重新登录。'
  },
  {
    key: 'practiceAnswerWorkerPaused',
    name: '暂停答题队列处理',
    icon: CirclePause,
    description: '暂停后仍接收答题记录，已排队的任务将在恢复后继续处理。',
    on: '已暂停', off: '未暂停',
    enable: '暂停处理', disable: '恢复处理',
    restore: '队列服务将继续处理待办任务。'
  }
] as const;

async function toggle(item: typeof switches[number]) {
  if (busy.value || confirming.value || !controls.value) return;
  const next = !controls.value[item.key];
  const action = next ? item.enable : item.disable;
  confirming.value = true;
  try {
    await ElMessageBox.confirm(next ? item.description : item.restore, action + '？', {
      type: next ? 'warning' : 'info',
      confirmButtonText: '确认' + action,
      confirmButtonClass: next ? 'el-button--danger' : '',
      cancelButtonText: '取消',
      closeOnClickModal: false,
      autofocus: false
    });
  } catch {
    return;
  } finally {
    confirming.value = false;
  }
  try {
    if (await save(item.key, next)) ElMessage.success('已' + action);
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : '未能保存系统控制，请重新检查状态');
  }
}

function updatedAt(key: ControlKey) {
  const time = controls.value?.[`${key}UpdatedAt`];
  return time ? formatDateTime(time) : '';
}
</script>

<template>
  <section class="admin-page">
    <PageHeader title="安全设置">
      <span v-if="health" class="checked-time">上次检查 {{ formatDateTime(health.checkedAt) }}</span>
      <ElButton :loading="checking" :disabled="!!saving" @click="refresh">
        <RefreshCw v-if="!checking" :size="16" />刷新状态
      </ElButton>
    </PageHeader>

    <div class="settings-layout">
      <div class="settings-main">
        <section class="security">
          <h2>账号安全</h2>
          <div class="account-row">
            <span class="avatar" aria-hidden="true">{{ account.slice(0, 1).toUpperCase() }}</span>
            <div class="identity">
              <strong :title="account">{{ account }}</strong>
              <span :title="auth.user?.username">登录账号 {{ auth.user?.username }}</span>
            </div>
            <ElButton @click="passwordVisible = true"><KeyRound :size="15" />修改密码</ElButton>
          </div>
        </section>

        <section class="controls" :aria-busy="busy">
          <div class="section-top">
            <h2>系统控制</h2>
            <RouterLink to="/audit-logs" class="audit-link">
              <ScrollText :size="15" />操作日志<ChevronRight :size="14" />
            </RouterLink>
          </div>
          <div v-if="controlError" class="system-error" role="alert">
            <CircleAlert :size="17" />{{ controlError }}
            <ElButton :disabled="busy" @click="refresh">重新加载</ElButton>
          </div>
          <div v-else-if="!controls" class="loading" role="status">正在获取系统控制状态…</div>
          <div v-for="item in switches" v-else :key="item.key" class="control-row">
            <component :is="item.icon" :size="20" />
            <div class="control-copy">
              <strong>{{ item.name }}</strong>
              <p>{{ item.description }}</p>
              <small v-if="updatedAt(item.key)">上次调整 {{ updatedAt(item.key) }}</small>
            </div>
            <div class="control-toggle">
              <span :class="{ restricted: controls[item.key] }">{{ controls[item.key] ? item.on : item.off }}</span>
              <ElSwitch :model-value="controls[item.key]" :loading="saving === item.key"
                :disabled="busy || confirming" :aria-label="item.name" @change="toggle(item)" />
            </div>
          </div>
        </section>
      </div>

      <section class="system-status" aria-label="系统状态" :aria-busy="checking">
        <div class="section-top">
          <h2>系统状态</h2>
          <span v-if="health?.version.server" class="version" :title="health.version.server">版本 {{ health.version.server }}</span>
        </div>
        <div v-if="healthError" class="system-error" role="alert">
          <CircleAlert :size="17" />{{ healthError }}
          <ElButton :disabled="busy" @click="refresh">重新加载</ElButton>
        </div>
        <SystemHealth v-else-if="health" :data="health" :paused="controls?.practiceAnswerWorkerPaused" />
        <div v-else class="loading" role="status">正在检查运行状态…</div>
      </section>
    </div>
    <PasswordDrawer v-model="passwordVisible" />
  </section>
</template>

<style scoped>
.checked-time, .version { color: var(--muted); font-size: 13px; }
.checked-time { margin-right: 5px; }
.version { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.settings-layout {
  --inset: clamp(24px, 3vw, 52px);
  display: grid;
  align-items: start;
  grid-template-columns: minmax(0, 1.5fr) minmax(350px, 1fr);
  gap: var(--inset);
}
.settings-main { padding: 25px 0 0; }
.system-status {
  background: var(--subtle);
  padding: 25px clamp(22px, 2.1vw, 32px) 12px;
  border-radius: 13px;
}
.section-top, .account-row, .control-toggle, .audit-link {
  display: flex;
  align-items: center;
  gap: 15px;
}
.section-top { justify-content: space-between; }
.settings-layout h2 { color: var(--ink); font-size: 18px; line-height: 1.5; font-weight: 650; margin: 0; flex: none; }
.account-row { padding: 25px 0 30px; }
.avatar {
  height: 46px;
  width: 46px;
  flex: none;
  display: grid;
  place-items: center;
  background: var(--soft);
  color: var(--blue);
  font-size: 20px;
  border-radius: 50%;
  font-weight: 600;
}
.identity { flex: 1; min-width: 0; }
.identity > * { display: block; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.identity span { color: var(--muted); font-size: 13px; margin-top: 4px; }
.identity strong, .control-copy strong { color: var(--ink); font-size: 15px; font-weight: 550; }
.controls { padding-top: 28px; border-top: 1px solid var(--line); }
.audit-link { gap: 5px; text-decoration: none; font-size: 13px; color: var(--blue); }
.audit-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.control-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 13px;
  padding: 24px 0;
}
.control-row + .control-row { border-top: 1px solid var(--line); }
.control-row > svg { color: #506684; margin-top: 2px; }
.control-copy p { color: var(--muted); font-size: 13px; line-height: 1.7; margin: 6px 0 0; }
.control-copy small { display: block; color: var(--muted); font-size: 12px; margin-top: 8px; }
.control-toggle { align-self: start; gap: 12px; font-size: 13px; color: var(--muted); margin-top: -3px; }
.control-toggle .restricted { color: var(--danger); }
.control-toggle .el-switch { --el-switch-on-color: #d45b39; }
.loading, .system-error {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  padding: 32px 0;
  color: var(--muted);
  gap: 12px;
  overflow-wrap: anywhere;
}
.system-error { color: var(--danger); }
@media (max-width: 1250px) {
  .settings-layout { --inset: 24px; grid-template-columns: minmax(0, 1fr) minmax(335px, .78fr); }
}
</style>
