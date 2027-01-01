<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, reactive, shallowRef, useTemplateRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { ChevronDown, Maximize2, Megaphone, Minimize2, Send } from '@lucide/vue';
import { ElAutocomplete } from 'element-plus/es/components/autocomplete/index';
import 'element-plus/es/components/autocomplete/style/css';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElDialog } from 'element-plus/es/components/dialog/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { ElSwitch } from 'element-plus/es/components/switch/index';
import { api } from '../../api/request';
import { dismissScrolledSelect } from '../admin/selectDefaults';
import { noticeDraft, noticeIssue, noticePayload, type Notice } from './notice';

const MarkdownDocument = defineAsyncComponent(() => import('../workspace/MarkdownDocument.vue'));
const { original, categories } = defineProps<{ original?: Notice; categories: string[] }>();
const emit = defineEmits<{ close: []; published: [showLatest: boolean] }>();
const initial = noticeDraft(original);
const draft = reactive({ ...initial });
const dirty = computed(() => Object.entries(initial).some(([key, value]) => draft[key as keyof typeof initial] !== value));
const titleField = useTemplateRef('titleField');
const summaryField = useTemplateRef('summaryField');
const categoryField = useTemplateRef('categoryField');
const editor = useTemplateRef('editor');
const expanded = shallowRef(false);
const uploading = shallowRef(false);
const saving = shallowRef(false);
const saved = shallowRef(false);
const error = shallowRef('');
const invalid = shallowRef('');
const warning = computed(() => {
  if (draft.isPinned && !initial.isPinned) return '将替换原置顶公告，未读用户会看到弹窗提醒。';
  if (!draft.isPinned && initial.isPinned) return '更新后将同时取消置顶。';
  return original ? '更新后答题端会显示新内容。' : '发布后，所有学生都能在答题端查看。';
});

// The reader renders the title as plain text even when it contains Markdown punctuation.
const previewTitle = computed(() => draft.title.replace(/[\\`*_{}[\]()#+.!<>|~$-]/g, '\\$&'));

watch(draft, () => {
  invalid.value = '';
  error.value = '';
});

function enterSummary(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  summaryField.value?.focus();
}

function suggestTags(query: string) {
  const term = categories.includes(query) ? '' : query.trim().toLowerCase();
  return categories.filter(item => item.toLowerCase().includes(term)).map(value => ({ value }));
}

function toggleTags() {
  const field = categoryField.value;
  if (!field || saving.value) return;
  if (field.activated && field.suggestions.length) return field.close();
  // The chevron shows every preset even after entering a custom tag.
  field.focus();
  field.activated = true;
  void field.getData('');
}

async function publish() {
  if (saving.value || uploading.value || saved.value) return;
  const issue = noticeIssue(draft);
  if (issue) {
    invalid.value = issue.field;
    error.value = issue.text;
    if (issue.field === 'title') titleField.value?.focus();
    else if (issue.field === 'categoryLabel') categoryField.value?.focus();
    else if (issue.field === 'summary') summaryField.value?.focus();
    else await editor.value?.focus();
    return;
  }
  saving.value = true;
  error.value = '';
  try {
    const payload = noticePayload(draft, original);
    if (original) await api.put('/admin/announcements/' + original.id, payload);
    else await api.post('/admin/announcements', payload);
    saved.value = true;
    ElMessage.success(original ? '公告已更新' : '公告已发布到答题端');
    emit('published', !original || (draft.isPinned && !initial.isPinned));
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '公告发布失败，请重试';
  } finally {
    saving.value = false;
  }
}

async function canLeave() {
  if (saving.value) return false;
  if (saved.value || (!dirty.value && !uploading.value)) return true;
  try {
    await ElMessageBox.confirm(
      uploading.value ? '关闭会中断图片上传，尚未发布的修改也会丢失。' : '关闭后，尚未发布的修改会丢失。',
      '放弃编辑公告？',
      { type: 'warning', confirmButtonText: '放弃修改', cancelButtonText: '继续编辑', confirmButtonClass: 'el-button--danger' }
    );
    return true;
  } catch {
    return false;
  }
}

async function close() {
  if (await canLeave()) emit('close');
}

function protectDraft(event: BeforeUnloadEvent) {
  if (saved.value || (!dirty.value && !saving.value && !uploading.value)) return;
  event.preventDefault();
  event.returnValue = true;
}

onBeforeRouteLeave(canLeave);
onBeforeRouteUpdate(canLeave);
onMounted(() => window.addEventListener('beforeunload', protectDraft));
onBeforeUnmount(() => window.removeEventListener('beforeunload', protectDraft));
</script>

<template>
  <ElDialog :model-value="true" :before-close="close" append-to-body align-center
    @scroll.capture="dismissScrolledSelect"
    :fullscreen="expanded" width="min(1280px, calc(100vw - 48px))" class="notice-editor"
    :show-close="!saving" @opened="titleField?.focus()">
    <template #header="{ titleId }">
      <div class="notice-editor-head">
        <Megaphone :size="20" aria-hidden="true" />
        <h2 :id="titleId">{{ original ? '编辑公告' : '新增公告' }}</h2>
        <button type="button" class="expand" :aria-label="expanded ? '退出全屏' : '全屏编辑'"
          :title="expanded ? '退出全屏' : '全屏编辑'" @click="expanded = !expanded">
          <component :is="expanded ? Minimize2 : Maximize2" :size="17" />
        </button>
      </div>
    </template>
    <div class="notice-fields">
      <input ref="titleField" v-model="draft.title" maxlength="160" :disabled="saving" placeholder="输入公告标题"
        aria-label="公告标题" :aria-invalid="invalid === 'title'" class="notice-title"
        @keydown.enter.exact="enterSummary" />
      <div class="notice-meta">
        <div class="notice-tag">
          <label for="notice-category">公告标签</label>
          <ElAutocomplete id="notice-category" ref="categoryField" v-model="draft.categoryLabel" :maxlength="40" aria-label="公告标签" fit-input-width
            :fetch-suggestions="suggestTags" :debounce="0" :show-arrow="false" :disabled="saving"
            placeholder="选择或输入" :aria-invalid="invalid === 'categoryLabel'">
            <template #suffix>
              <button type="button" class="tag-toggle" aria-label="切换公告标签列表" :disabled="saving"
                @mousedown.stop.prevent @click.stop.prevent="toggleTags">
                <ChevronDown :size="16" aria-hidden="true" />
              </button>
            </template>
            <template #default="{ item }">
              <span :class="{ 'current-tag': draft.categoryLabel === item.value }">{{ item.value }}</span>
            </template>
          </ElAutocomplete>
        </div>
        <label>公告摘要
          <textarea ref="summaryField" v-model="draft.summary" rows="1" maxlength="300" :disabled="saving"
            placeholder="简短介绍本次更新，显示在公告列表中" :aria-invalid="invalid === 'summary'" />
          <span>{{ draft.summary.length }}/300</span>
        </label>
      </div>
      <MarkdownDocument ref="editor" v-model="draft.content" :title="previewTitle" announcement
        :disabled="saving" @uploading="uploading = $event" />
    </div>
    <template #footer>
      <div class="notice-editor-actions">
        <label class="pin-toggle">
          <ElSwitch v-model="draft.isPinned" :disabled="saving" aria-label="置顶公告" />置顶公告
        </label>
        <span v-if="error" role="alert">{{ error }}</span>
        <span v-else role="status">{{ warning }}</span>
        <ElButton :disabled="saving" @click="close">取消</ElButton>
        <ElButton type="primary" :loading="saving" :disabled="uploading || saved" @click="publish">
          <Send v-if="!saving" :size="16" aria-hidden="true" />
          {{ uploading ? '图片上传中…' : original ? '发布更新' : '立即发布' }}
        </ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
:global(.el-dialog.notice-editor) {
  display: flex;
  flex-direction: column;
  height: min(960px, calc(100dvh - 48px));
  --qe-blue: var(--blue);
}
:global(.el-dialog.notice-editor.is-fullscreen) {
  height: 100dvh;
  max-height: 100dvh;
  max-width: none;
}
:global(.notice-editor > .el-dialog__body) {
  min-height: 0;
  flex: 1;
  overflow: auto;
}
:global(.notice-editor .el-dialog__headerbtn) { top: 18px; right: 15px; }
.notice-editor-head, .notice-editor-actions, .pin-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
}
.notice-editor-head { color: var(--blue); }
.notice-editor-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 650;
  color: var(--ink);
}
.expand {
  margin-left: auto;
  margin-right: 6px;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  color: var(--muted);
  background: none;
  cursor: pointer;
}
.expand:hover { background: var(--soft); color: var(--blue); }
.notice-fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 445px;
  height: 100%;
}
.notice-title {
  font: inherit;
  font-size: 23px;
  font-weight: 650;
  color: var(--ink);
  line-height: 1.5;
  width: 100%;
  padding: 0;
  border: none;
  background: transparent;
  outline: none;
}
.notice-meta {
  display: grid;
  grid-template-columns: 225px minmax(0,1fr);
  gap: 20px;
}
.notice-meta label, .notice-tag {
  position: relative;
  display: flex;
  align-items: baseline;
  gap: 10px;
  white-space: nowrap;
  font-size: 13px;
  color: var(--muted);
}
.notice-meta .el-autocomplete { flex: 1; min-width: 0; }
.tag-toggle {
  display: grid;
  place-items: center;
  color: inherit;
  border: 0;
  padding: 0;
  background: transparent;
  width: 28px;
  height: 30px;
  margin-right: -6px;
  border-radius: 5px;
}
.tag-toggle:hover { color: var(--blue); }
.tag-toggle svg { pointer-events: none; }
.notice-meta textarea {
  font: inherit;
  line-height: 20px;
  min-width: 0;
  flex: 1;
  padding: 7px 10px;
  border: 1px solid #d4ddeb;
  border-radius: 8px;
  color: var(--ink);
  outline: none;
  field-sizing: content;
  max-height: 76px;
  padding-right: 76px;
  resize: none;
}
.notice-meta span {
  position: absolute;
  right: 14px;
  bottom: 8px;
  line-height: 20px;
  color: var(--muted);
  font-size: 12px;
}
.notice-meta :focus { border-color: var(--blue); }
.notice-fields [aria-invalid=true] { outline: 2px solid var(--danger); outline-offset: 1px; }
.notice-fields ::placeholder { color: #8b99b0; }
.notice-editor-actions { text-align: left; }
.pin-toggle { font-size: 14px; color: var(--ink); cursor: pointer; }
.notice-editor-actions > span {
  margin-right: auto;
  color: var(--muted);
  font-size: 13px;
  max-width: 60%;
  overflow-wrap: anywhere;
}
.notice-editor-actions > span[role=alert] { color: var(--danger); }
.notice-editor-actions .el-button { margin: 0; }
/* MarkdownDocument uses the question dialog's button reset on the workspace. */
.notice-fields :deep(.md-document button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  cursor: pointer;
  font: inherit;
}
.notice-fields :deep(.md-document :where(.md-group button, .md-modes button:not([aria-pressed="true"]), .md-status button, .md-blank button)) {
  background-color: transparent;
}
.notice-fields :deep(.md-document :where(.md-group button, .md-status button)) { color: inherit; padding: 0; }
.notice-fields :deep(.md-document button:disabled) { cursor: not-allowed; opacity: .5; }
.notice-fields :deep(.md-modes button) { gap: 5px; }
</style>
