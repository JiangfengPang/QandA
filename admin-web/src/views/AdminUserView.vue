<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { RefreshCw, Search, ShieldCheck } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElInput } from 'element-plus/es/components/input/index';
import { useAuthStore } from '../stores/auth';
import { formatDateTime } from '../utils/date';
import PageHeader from '../components/admin/PageHeader.vue';
import AccountIdentity from '../components/accounts/AccountIdentity.vue';
import AccountPager from '../components/accounts/AccountPager.vue';
import AccountState from '../components/accounts/AccountState.vue';
import { useAccounts } from '../components/accounts/useAccounts';
import { useAccountActions } from '../components/accounts/useAccountActions';
import '../components/accounts/accounts.css';

const auth = useAuthStore();
const { search, applySearch, page, size, filtered, result, busy, error, reload } =
  useAccounts('admins', useRouter());
const { updating, toggle } = useAccountActions(reload, () => busy.value);
const locked = computed(() => busy.value || updating.value);
const toolbar = useTemplateRef('toolbar');
watch([page, size], () => toolbar.value?.scrollIntoView({ block: 'nearest' }));
</script>

<template>
  <section class="admin-page accounts-page">
    <PageHeader title="管理员账号" :count="result?.meta.total">
      <ElButton :disabled="locked" :loading="busy" @click="reload">
        <span class="account-controls"><RefreshCw v-if="!busy" :size="15" />刷新</span>
      </ElButton>
    </PageHeader>

    <div ref="toolbar" class="account-toolbar">
      <ElInput v-model="search" class="admin-search" clearable :prefix-icon="Search" :disabled="updating"
        aria-label="搜索管理员" placeholder="搜索账号、昵称或邮箱" @keyup.enter="applySearch" />
      <RouterLink class="security" to="/settings"><ShieldCheck :size="16" />安全设置</RouterLink>
    </div>

    <div class="account-results" :inert="locked" :aria-busy="busy">
      <table class="account-table" aria-label="管理员账号">
        <colgroup>
          <col style="width: 28%" /><col /><col style="width: 14%" /><col style="width: 21%" /><col style="width: 12%" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">昵称与账号</th>
            <th scope="col">QQ 邮箱</th>
            <th scope="col">账号状态</th>
            <th scope="col">创建时间</th>
            <th scope="col">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in result?.rows" :key="row.id">
            <td><AccountIdentity :account="row" :current="row.id === auth.user?.id" /></td>
            <td class="address" :title="row.email || undefined">{{ row.email || '未绑定邮箱' }}</td>
            <td>
              <span class="account-status" :class="{ active: row.isActive }">
                {{ row.isActive ? '已启用' : '已停用' }}
              </span>
            </td>
            <td class="account-date">{{ formatDateTime(row.createdAt) }}</td>
            <td>
              <RouterLink v-if="row.id === auth.user?.id" class="account-link self-info"
                to="/settings?tab=password">修改密码</RouterLink>
              <button v-else class="account-link" :class="{ stop: row.isActive }" :disabled="locked"
                @click="toggle(row)">{{ row.isActive ? '停用账号' : '启用账号' }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AccountState v-if="!result?.rows.length" :busy="busy" :filtered="filtered" :error="error" name="管理员账号"
      @retry="reload" @reset="search = ''" />
    <AccountPager v-else v-model:page="page" v-model:size="size" :total="result.meta.total" :disabled="locked" />
  </section>
</template>

<style scoped>
.admin-search { max-width: 320px; }
.security {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: var(--blue);
  text-decoration: none;
  font-size: 14px;
}
.security:hover { text-decoration: underline; text-underline-offset: 4px; }
.address { overflow: hidden; text-overflow: ellipsis; }
.self-info { text-decoration: none; }
</style>
