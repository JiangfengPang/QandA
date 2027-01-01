<script setup lang="ts">
import { computed } from 'vue';
import { Copy } from '@lucide/vue';
import { ElMessage } from 'element-plus/es/components/message/index';
import type { Account, AdminAccount } from './accounts';

const props = defineProps<{ account: Account | AdminAccount; current?: boolean; interactive?: boolean }>();
defineEmits<{ open: [] }>();

const adminName = computed(() => 'username' in props.account ? props.account.username : '');
const label = computed(() => props.account.nickname || adminName.value || '未设置昵称');
const palettes = ['#245dc8', '#17756b', '#7557b3', '#b55b1d', '#b34a75'];
const color = computed(() => palettes[(props.account.id.codePointAt(props.account.id.length - 1) ?? 0) % palettes.length]);

async function copy(address: string) {
  try {
    await navigator.clipboard.writeText(address);
    ElMessage.success('邮箱已复制');
  } catch {
    ElMessage.warning('未能复制，请选中邮箱地址手动复制');
  }
}
</script>

<template>
  <div class="identity">
    <span class="initial" :style="{ color }" aria-hidden="true">{{ Array.from(label)[0].toUpperCase() }}</span>
    <div class="identity-lines">
      <div class="name">
        <button v-if="interactive" class="person" :title="label" @click="$emit('open')">{{ label }}</button>
        <strong v-else class="person" :title="label">{{ label }}</strong>
        <small v-if="current" class="current">当前账号</small>
        <small v-else-if="account.nicknameViolation" class="issue">昵称不合规</small>
      </div>
      <span v-if="adminName" class="secondary" :title="adminName">{{ adminName }}</span>
      <button v-else-if="account.email" class="address" :title="'复制邮箱 ' + account.email" @click="copy(account.email)">
        <span class="secondary">{{ account.email }}</span><Copy :size="12" aria-hidden="true" />
      </button>
      <span v-else class="secondary">未绑定邮箱</span>
    </div>
  </div>
</template>

<style scoped>
.identity, .name, .address {
  display: flex;
  align-items: center;
  gap: 7px;
}
.identity { gap: 11px; }
.initial {
  width: 36px;
  height: 36px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-size: 15px;
  font-weight: 600;
  background: color-mix(in srgb, currentColor 11%, white);
}
.identity-lines { min-width: 0; line-height: 1.5; }
.name { color: var(--ink); }
.person, .address, .secondary {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font: inherit;
}
button {
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  text-align: left;
  color: inherit;
}
.person { font-size: 14px; font-weight: 600; }
.name small { flex: none; font-size: 11px; border-radius: 4px; padding: 1px 5px; }
.current { color: var(--blue); background: var(--soft); }
.issue { color: var(--danger); background: #fff1f2; }
.secondary, .address { font-size: 12px; color: var(--muted); }
.address { display: flex; max-width: 100%; gap: 4px; user-select: text; }
.address .secondary { color: inherit; }
.address svg { flex: none; display: none; }
.address:is(:hover, :focus-visible) svg { display: block; }
button:is(:hover,:focus-visible) { color: var(--blue); }
</style>
