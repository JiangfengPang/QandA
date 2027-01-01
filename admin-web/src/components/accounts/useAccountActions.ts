import { shallowRef } from 'vue';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { api } from '../../api/request';
import type { Account, AccountAction, AdminAccount, StudentRow } from './accounts';

type Change = {
  title: string;
  message: string;
  endpoint: string;
  payload: { isActive: boolean } | { aiTutorEnabled: boolean } | { nickname: string } | { ids: string[]; action: AccountAction };
  success: string;
  destructive: boolean;
};

export function useAccountActions(reload: () => Promise<void>, locked: () => boolean) {
  const updating = shallowRef(false);

  async function confirm(change: Change) {
    if (locked() || updating.value) return;
    updating.value = true;
    try {
      await ElMessageBox.confirm(change.message, change.title, {
        confirmButtonText: change.title,
        cancelButtonText: '取消',
        confirmButtonClass: change.destructive ? 'el-button--danger' : undefined,
        type: change.destructive ? 'warning' : 'info'
      });
      await api.patch(change.endpoint, change.payload);
      ElMessage.success(change.success);
      await reload();
    } catch (cause) {
      if (cause !== 'cancel' && cause !== 'close') {
        ElMessage.error(cause instanceof Error ? cause.message : '操作失败，请重试');
      }
    } finally {
      updating.value = false;
    }
  }

  function toggle(row: StudentRow | AdminAccount) {
    const admin = 'username' in row;
    const account = admin ? row.username : row.nickname;
    const role = admin ? '管理员' : '用户';
    const action = row.isActive ? '停用' : '启用';
    const surface = admin ? '管理端' : '答题端';
    return confirm({
      title: action + role,
      message: row.isActive
        ? '停用后，“' + account + '”将无法使用' + surface + '。'
        : '启用后，“' + account + '”将恢复' + surface + '的访问权限。',
      endpoint: '/admin/' + (admin ? 'admins/' : 'users/') + encodeURIComponent(row.id),
      payload: { isActive: !row.isActive },
      success: role + '已' + action,
      destructive: row.isActive
    });
  }

  function toggleTutor(row: StudentRow) {
    const enable = !row.aiTutorEnabled;
    const title = enable ? '授权 AI 讲题' : '撤销 AI 讲题';
    const account = row.email || row.nickname;
    return confirm({
      title,
      message: enable
        ? `允许“${account}”使用 AI 讲题？问答不限次数，费用由站点的 DeepSeek 账户承担。`
        : `撤销后，“${account}”将不能再发起 AI 讲题或追问。`,
      endpoint: '/admin/users/' + encodeURIComponent(row.id),
      payload: { aiTutorEnabled: enable },
      success: enable ? '已授权 AI 讲题' : '已撤销 AI 讲题',
      destructive: !enable
    });
  }

  function resetNickname(row: Account) {
    const nickname = '用户' + row.id.slice(-6);
    return confirm({
      title: '重置昵称',
      message: '将“' + row.nickname + '”重置为“' + nickname + '”？',
      endpoint: '/admin/users/' + encodeURIComponent(row.id),
      payload: { nickname },
      success: '昵称已重置',
      destructive: true
    });
  }

  function batch(action: AccountAction, selected: StudentRow[]) {
    const ids = selected.filter(row => action === 'resetNickname' || row.isActive === (action === 'disable')).map(row => row.id);
    if (!ids.length) return;
    const title = { enable: '批量启用', disable: '批量停用', resetNickname: '批量重置昵称' }[action];
    const message = {
      enable: ' 位用户将恢复答题端的访问权限。',
      disable: ' 位用户将无法使用答题端。',
      resetNickname: ' 位用户的昵称将改为“用户”加上账号 ID 的末六位，原昵称无法恢复。'
    }[action];
    return confirm({
      title,
      message: '所选账号中，' + ids.length + message,
      endpoint: '/admin/users/batch',
      payload: { ids, action },
      success: '已处理 ' + ids.length + ' 个账号',
      destructive: action !== 'enable'
    });
  }

  return { updating, toggle, toggleTutor, resetNickname, batch };
}
