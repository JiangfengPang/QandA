<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronDown, Database, KeyRound, LogOut, RefreshCw, Settings } from '@lucide/vue';
import { ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus/es/components/dropdown/index';
import 'element-plus/es/components/dropdown/style/css';
import { ElPopover } from 'element-plus/es/components/popover/index';
import 'element-plus/es/components/popover/style/css';
import { useAuthStore } from '../../stores/auth';
import { api } from '../../api/request';

type Status = {
  api: string; database: string; checkedAt: string;
  subjectCount: number; bankCount: number; questionCount: number; userCount: number; answerCount: number;
};

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const name = computed(() => String(auth.user?.nickname || auth.user?.username || '管理员'));
const status = shallowRef<Status>();
const checking = shallowRef(false);
const online = computed(() => status.value?.api === 'ok' && status.value?.database === 'ok');
const statusText = computed(() => online.value ? '服务正常' : checking.value ? '检测中' : '检测失败');
const controller = new AbortController();

async function check() {
  if (checking.value) return;
  checking.value = true;
  try {
    status.value = await api.get('/admin/system/status', { signal: controller.signal });
  } catch {
    status.value = undefined;
  } finally {
    checking.value = false;
  }
}
async function logout() {
  await auth.logout();
  await router.replace('/login');
}
onMounted(check);
onBeforeUnmount(() => controller.abort());
watch(() => route.path, check);
</script>

<template>
  <div class="account-tools">
    <ElPopover trigger="click" placement="bottom-end" :width="246" :show-arrow="false" @show="check">
      <template #reference>
        <button class="service" :aria-label="statusText" :title="statusText">
          <i :class="{ online }"></i><span>{{ statusText }}</span>
        </button>
      </template>
      <div class="service-info">
        <strong><Database :size="17" />{{ online ? '接口与数据库正常' : statusText }}</strong>
        <template v-if="status">
          <p>{{ status.subjectCount }} 个科目，{{ status.bankCount }} 个题库，共 {{ status.questionCount }} 题</p>
          <p>{{ status.userCount }} 位用户，累计答题 {{ status.answerCount }} 次</p>
          <small>上次检测 {{ new Date(status.checkedAt).toLocaleTimeString() }}</small>
        </template>
        <button :disabled="checking" @click="check"><RefreshCw :size="13" />{{ checking ? '检测中…' : '重新检测' }}</button>
      </div>
    </ElPopover>
    <ElDropdown trigger="click" :show-arrow="false" placement="bottom-end">
      <button class="account" aria-label="账户菜单">
        <b>{{ name.slice(0, 1).toUpperCase() }}</b><span>{{ name }}</span><ChevronDown :size="14" />
      </button>
      <template #dropdown>
        <ElDropdownMenu>
          <ElDropdownItem @click="router.push('/settings?tab=password')"><KeyRound :size="15" />&ensp;修改密码</ElDropdownItem>
          <ElDropdownItem @click="router.push('/settings')"><Settings :size="15" />&ensp;安全设置</ElDropdownItem>
          <ElDropdownItem divided @click="logout"><LogOut :size="15" />&ensp;退出登录</ElDropdownItem>
        </ElDropdownMenu>
      </template>
    </ElDropdown>
  </div>
</template>

<style scoped>
.account-tools, .service, .account, .service-info strong, .service-info button {
  display: flex;
  align-items: center;
  gap: 9px;
}
.account-tools { margin-left: auto; gap: 21px; flex: none; white-space: nowrap; }
button { font: inherit; background: none; padding: 0; border: 0; color: inherit; }
.service { font-size: 13px; color: #556984; height: 34px; }
.service i { width: 7px; height: 7px; border-radius: 50%; background: #e18a1b; }
.service i.online { background: #14a978; box-shadow: 0 0 0 3px #e1f7ef; }
.account { font-size: 13px; font-weight: 550; color: #354665; }
.account-tools :deep(.el-dropdown) { padding-left: 20px; border-left: 1px solid var(--line); }
.account span { max-width: 105px; overflow: hidden; text-overflow: ellipsis; }
.account b {
  display: grid; place-items: center; width: 32px; height: 32px; font-weight: 600;
  border-radius: 50%; color: #2651b6; background: #e4edff;
}
button:hover { color: var(--blue); }
.service-info { padding: 5px; font-size: 13px; }
.service-info button { color: var(--blue); margin-top: 12px; gap: 5px; }
.service-info small { color: var(--muted); font-size: 12px; }
@media(max-width: 900px) { .account span, .account svg, .service span { display: none; } .account-tools { gap: 12px; } }
</style>
