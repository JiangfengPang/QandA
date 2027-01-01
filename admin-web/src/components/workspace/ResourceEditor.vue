<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { ElDialog } from 'element-plus/es/components/dialog/index';
import { ElSwitch } from 'element-plus/es/components/switch/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { Check, ChevronDown, Trash2 } from '@lucide/vue';
import { api } from '../../api/request';
import type { SubjectNode, BankNode } from './types';

const props = defineProps<{ kind: 'subject' | 'bank'; subject?: SubjectNode; bank?: BankNode }>();
const emit = defineEmits<{ close: []; saved: [subjectId?: string, bankId?: string] }>();
const isBank = props.kind === 'bank';
const label = isBank ? '题库' : '科目';
const item = isBank ? props.bank : props.subject;
const title = (item ? '编辑' : '新增') + label;
const url = (isBank ? '/admin/banks' : '/admin/subjects') + (item ? '/' + item.id : '');
const colors = ['#285ce6', '#8b5cc7', '#d85076', '#d68728', '#238572', '#278bb2'];
const draft = reactive({
  name: item?.name || '',
  description: item?.description || '',
  color: isBank ? '' : props.subject?.color || '',
  active: item?.isActive ?? true
});
const original = JSON.stringify(draft);
const dirty = computed(() => original !== JSON.stringify(draft));
const nameField = useTemplateRef('nameField');
const error = ref('');
const busy = ref(false);
const danger = ref(false);
const count = props.bank?.questionCount ?? props.subject?.banks.reduce((n, b) => n + b.questionCount, 0) ?? 0;

async function discard() {
  if (busy.value) return false;
  if (!dirty.value) return true;
  try {
    await ElMessageBox.confirm('尚有未保存的修改，确定要放弃吗？', '放弃修改', {
      confirmButtonText: '放弃修改',
      cancelButtonText: '继续编辑',
      type: 'warning'
    });
    return true;
  } catch {
    return false;
  }
}
async function close() {
  if (await discard()) emit('close');
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value || busy.value) event.preventDefault();
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload));
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));
onBeforeRouteLeave(discard);
onBeforeRouteUpdate(discard);

async function save() {
  if (busy.value) return;
  const name = draft.name.trim();
  const color = draft.color.trim();
  if (!name) {
    nameField.value?.focus();
    error.value = '请填写' + label + '名称';
    return;
  }
  if (
    color &&
    color !== props.subject?.color &&
    (!/^(?:#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|rgba?\([\d.,%\s/]+\))$/i.test(color) ||
      !CSS.supports('color', color))
  ) {
    error.value = '请使用十六进制、RGB 或 RGBA 颜色';
    return;
  }
  busy.value = true;
  try {
    const payload = {
      name,
      description: draft.description.trim(),
      isActive: draft.active,
      ...(isBank ? { subjectId: props.subject!.id } : { color: color || null })
    };
    const saved = item
      ? await api.put<{ id: string }>(url, payload)
      : await api.post<{ id: string }>(url, payload);
    ElMessage.success(label + (item ? '已保存' : '已创建'));
    if (item) emit('saved');
    else if (isBank) emit('saved', props.subject!.id, saved.id);
    else emit('saved', saved.id);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '保存失败，请重试';
  } finally {
    busy.value = false;
  }
}

async function remove(clear = false) {
  if (!item || busy.value) return;
  const action = clear ? '清空题目' : '删除' + label;
  const impact = (isBank ? '' : props.subject!.banks.length + ' 个题库及其中的 ') + count + ' 道题';
  const message = '将永久删除' + impact + (clear ? '，保留题库' : '') + '。请输入「' + item.name + '」确认。';
  try {
    await ElMessageBox.prompt(message, action, {
      type: 'warning',
      inputPlaceholder: label + '名称',
      inputValidator: (v) => v?.trim() === item.name.trim() || '名称不匹配',
      confirmButtonText: action,
      confirmButtonClass: 'el-button--danger',
      cancelButtonText: '取消',
      closeOnClickModal: false
    });
  } catch {
    return;
  }
  busy.value = true;
  try {
    await api.delete(url + (clear ? '/questions' : ''));
    ElMessage.success(clear ? '题目已清空' : label + '已删除');
    emit('saved');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '操作失败，请重试';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ElDialog
    :model-value="true"
    :title="title"
    class="resource-dialog"
    append-to-body
    align-center
    width="min(480px, 95vw)"
    :close-on-click-modal="false"
    :before-close="close"
    @opened="nameField?.focus()"
  >
    <form class="resource" @submit.prevent="save" @input="error = ''">
      <div v-if="isBank" class="parent">
        所属科目 <strong>{{ subject!.name }}</strong>
      </div>
      <label
        >{{ label }}名称
        <input
          ref="nameField"
          v-model="draft.name"
          :maxlength="isBank ? 180 : 120"
          :placeholder="isBank ? '例如，第一章 绪论' : '例如，大学语文'"
        />
      </label>
      <label
        >{{ label }}说明
        <textarea v-model="draft.description" rows="3" placeholder="选填" />
      </label>
      <div v-if="!isBank">
        <label for="subject-color">科目颜色</label>
        <div class="colors">
          <button
            v-for="color in colors"
            :key="color"
            type="button"
            :style="{ backgroundColor: color }"
            :aria-label="'使用颜色 ' + color"
            :aria-pressed="color === draft.color"
            @click="
              draft.color = color;
              error = '';
            "
          >
            <Check v-if="color === draft.color" :size="16" />
          </button>
          <input id="subject-color" v-model="draft.color" maxlength="32" placeholder="默认颜色" />
        </div>
        <small>用于答题端的科目封面。清空后自动配色。</small>
      </div>
      <div class="availability">
        <div>
          启用{{ label }}
          <small v-if="isBank && !subject?.isActive">所属科目已停用，答题端暂不可见。</small>
          <small v-else>{{ draft.active ? '答题端可见' : '答题端隐藏，后台可继续编辑' }}</small>
        </div>
        <ElSwitch v-model="draft.active" :aria-label="'启用' + label" />
      </div>
      <div v-if="error" role="alert">{{ error }}</div>
      <div v-if="danger" class="danger">
        <button v-if="bank?.questionCount" type="button" @click="remove(true)">清空全部 {{ count }} 道题</button>
        <button type="button" @click="remove()"><Trash2 :size="14" />删除{{ label }}</button>
      </div>
      <footer>
        <button v-if="item" type="button" class="more" :aria-expanded="danger" @click="danger = !danger">
          更多操作 <ChevronDown :size="14" />
        </button>
        <button type="button" :disabled="busy" @click="close">取消</button>
        <button class="save" :disabled="busy">{{ busy ? '处理中…' : item ? '保存修改' : '创建' + label }}</button>
      </footer>
    </form>
  </ElDialog>
</template>

<style scoped>
:global(.el-dialog.resource-dialog) {
  border-radius: 16px;
  padding: 24px;
  max-height: 94dvh;
  overflow: auto;
  --el-color-primary: #285ce6;
}
.resource {
  display: grid;
  gap: 17px;
  color: #233653;
  font-weight: 500;
}
label,
small {
  display: block;
}
input,
textarea {
  display: block;
  font: inherit;
  font-weight: 400;
  border: 1px solid #d6dfea;
  border-radius: 8px;
  padding: 9px 12px;
  width: 100%;
  margin-top: 7px;
  color: inherit;
  resize: vertical;
}
input:focus,
textarea:focus {
  outline: 2px solid #a6c2ff;
  border-color: #285ce6;
}
small,
.parent,
.more {
  font-weight: 400;
  color: #677790;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.parent strong {
  color: #273851;
  margin-left: 6px;
}
small {
  margin-top: 5px;
  font-size: 12px;
}
.colors,
.availability,
footer,
.danger,
button {
  display: flex;
  align-items: center;
  gap: 8px;
}
.availability {
  justify-content: space-between;
}
button {
  border: 1px solid #d6dfea;
  background: white;
  justify-content: center;
  border-radius: 8px;
  color: inherit;
  padding: 9px 16px;
  cursor: pointer;
}
button:hover {
  border-color: #285ce6;
  color: #285ce6;
}
button:disabled {
  opacity: 0.6;
  cursor: wait;
}
.colors {
  margin: 7px 0;
  flex-wrap: wrap;
}
.colors button {
  height: 25px;
  width: 25px;
  border: 0;
  border-radius: 50%;
  padding: 0;
  color: white;
}
.colors button:hover {
  outline: 3px solid #dce8fc;
}
.colors input {
  flex: 1;
  min-width: 110px;
  margin: 0;
  padding: 6px 8px;
}
.more {
  margin-right: auto;
  border: none;
  padding-left: 0;
  padding-right: 0;
}
footer {
  border-top: 1px solid #e7ecf4;
  padding-top: 16px;
  justify-content: flex-end;
}
.save,
.save:hover {
  background: #285ce6;
  color: white;
  border-color: #285ce6;
}
.danger {
  flex-wrap: wrap;
}
.danger button,
[role='alert'] {
  color: #c13838;
  border-color: #f3d7d7;
}
@media (max-width: 390px) {
  button {
    padding: 8px 10px;
  }
}
</style>
