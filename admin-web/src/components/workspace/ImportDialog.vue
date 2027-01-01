<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { ArrowRight, CheckCircle2, ChevronRight, FileJson, LoaderCircle, UploadCloud } from '@lucide/vue';
import { ElDialog } from 'element-plus/es/components/dialog/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { ElOption, ElSelect } from 'element-plus/es/components/select/index';
import { api } from '../../api/request';
import { dismissScrolledSelect, escapeSelect, selectDefaults } from '../admin/selectDefaults';
import type { BankNode, SubjectNode } from './types';
import { assertImportSize, importExample, maxImportBytes, prepareImport, type ImportPreview, type ImportResult } from './importSource';

const props = defineProps<{ subjects: SubjectNode[]; subject?: SubjectNode; bank?: BankNode }>();
const emit = defineEmits<{ close: []; imported: [subjectId: string, bankId: string] }>();
const subjectId = shallowRef(props.bank?.subjectId || props.subject?.id || '');
const bankId = shallowRef(props.bank?.id || '');
const targetSubject = computed(() => props.subjects.find(item => item.id === subjectId.value));
const sourceText = shallowRef('');
const fileName = shallowRef('');
const dragging = shallowRef(false);
const error = shallowRef('');
const pending = shallowRef<'read' | 'preview' | 'save' | ''>('');
const acknowledged = shallowRef(false);
const plan = shallowRef<{ source: ReturnType<typeof prepareImport>; preview: ImportPreview }>();
const preview = computed(() => plan.value?.preview);
const existingSubject = computed(() => props.subjects.find(item => item.id === preview.value?.subjectId));
const existingBank = computed(() => existingSubject.value?.banks.find(item => item.id === preview.value?.bankId));
const file = useTemplateRef('file');
const review = useTemplateRef('review');
const editor = useTemplateRef('editor');
const alert = useTemplateRef('alert');
const dirty = computed(() => Boolean(sourceText.value.trim()));
const mismatch = computed(() => {
  if (!plan.value) return false;
  const { source, preview } = plan.value;
  return Boolean((subjectId.value && source.subjectName && source.subjectName !== preview.subjectName)
    || (bankId.value && source.bankName && source.bankName !== preview.bankName));
});

watch([subjectId, bankId, sourceText], () => { error.value = ''; });

async function confirmDiscard(action: string) {
  if (!dirty.value) return true;
  try {
    await ElMessageBox.confirm('当前 JSON 内容尚未导入，继续后会丢失。', action + '？', {
      cancelButtonText: '保留内容', confirmButtonText: action, type: 'warning'
    });
    return true;
  } catch {
    return false;
  }
}

async function close() {
  if (!pending.value && await confirmDiscard('放弃导入')) emit('close');
}

function preventLosingInput(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault();
}
onMounted(() => window.addEventListener('beforeunload', preventLosingInput));
onBeforeUnmount(() => window.removeEventListener('beforeunload', preventLosingInput));
onBeforeRouteLeave(() => pending.value ? false : confirmDiscard('离开工作台'));
onBeforeRouteUpdate(() => pending.value ? false : confirmDiscard('切换题库'));

function report(message: string) {
  error.value = message;
  void nextTick(() => alert.value?.focus());
}

async function replaceText(value: string) {
  if (!await confirmDiscard(value ? '替换内容' : '清空内容')) return;
  fileName.value = '';
  sourceText.value = value;
  error.value = '';
  await resetEditor();
}

async function resetEditor() {
  await nextTick();
  if (!editor.value) return;
  editor.value.setSelectionRange(0, 0);
  editor.value.scrollTo(0, 0);
  editor.value.focus();
}

async function readFile(files?: FileList | null) {
  dragging.value = false;
  if (pending.value || !files?.length) return;
  const selected = files[0];
  if (files.length > 1 || !/\.json$/i.test(selected.name)) {
    report('每次请选择一个 .json 文件。');
    return;
  }
  if (selected.size > maxImportBytes) return report('文件超过 5 MB，请分成多个文件后分别导入。');
  if (!await confirmDiscard('替换内容')) return;
  pending.value = 'read';
  error.value = '';
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await selected.arrayBuffer());
    if (!text.trim()) return report('文件没有内容，请选择其他 JSON 文件。');
    fileName.value = selected.name;
    sourceText.value = text;
    await resetEditor();
  } catch {
    report('无法读取文件，请确认使用 UTF-8 编码，或直接粘贴 JSON。');
  } finally {
    pending.value = '';
  }
}

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement;
  void readFile(input.files);
  input.value = '';
}

async function showPreview() {
  if (pending.value || !dirty.value) return;
  pending.value = 'preview';
  error.value = '';
  try {
    const source = prepareImport(sourceText.value, subjectId.value, bankId.value);
    const preview = await api.post<ImportPreview>('/admin/import/preview', source.body);
    assertImportSize({ ...source.body, expected: preview });
    plan.value = { source, preview };
    acknowledged.value = false;
    await nextTick();
    review.value?.focus();
  } catch (cause) {
    report(cause instanceof Error ? cause.message : '无法预览，请重试。');
  } finally {
    pending.value = '';
  }
}

async function edit() {
  plan.value = undefined;
  error.value = '';
  await resetEditor();
}

async function save() {
  if (pending.value || !plan.value || (plan.value.preview.updatedCount && !acknowledged.value)) return;
  pending.value = 'save';
  error.value = '';
  try {
    const result = await api.post<ImportResult>('/admin/import/json', {
      ...plan.value.source.body,
      expected: plan.value.preview
    });
    ElMessage.success(`已导入 ${result.questionCount} 题，新增 ${result.createdCount} 题，更新 ${result.updatedCount} 题`);
    sourceText.value = '';
    emit('imported', result.subject.id, result.bank.id);
  } catch (cause) {
    plan.value = undefined;
    report(cause instanceof Error ? cause.message : '导入失败，请重试。');
  } finally {
    pending.value = '';
  }
}
</script>

<template>
  <ElDialog
    :model-value="true" :title="plan ? '确认导入' : '导入题目'"
    class="bank-import" width="min(648px, 96vw)" align-center append-to-body
    @scroll.capture="dismissScrolledSelect"
    :close-on-click-modal="false" :show-close="!pending" :before-close="close"
  >
    <div v-if="preview && plan" ref="review" class="import-review" tabindex="-1">
      <p class="import-result"><CheckCircle2 :size="19" aria-hidden="true" />已校验 {{ preview.questionCount }} 道题</p>
      <h3 class="import-path">
        <span>{{ preview.subjectName }}<small v-if="!preview.subjectId">新科目</small></span>
        <ChevronRight :size="18" aria-hidden="true" />
        <span>{{ preview.bankName }}<small v-if="!preview.bankId">新题库</small></span>
      </h3>
      <p class="import-counts">
        <span>新增 <strong>{{ preview.createdCount }}</strong> 题</span>
        <span>更新 <strong>{{ preview.updatedCount }}</strong> 题</span>
      </p>
      <p v-if="mismatch" class="import-warning">文件中的名称与所选目标不同，将导入上方选定的位置。</p>
      <p v-if="(!subjectId && preview.subjectId) || (!bankId && preview.bankId)" class="import-warning">
        已匹配到现有{{ !subjectId && preview.subjectId ? '科目' : '题库' }}，将按文件更新名称、描述等信息。
      </p>
      <p v-if="existingSubject?.isActive === false || existingBank?.isActive === false" class="import-warning">
        目标已停用，导入后需启用才能在答题端看到。
      </p>
      <h4>题目预览</h4>
      <ol class="import-examples">
        <li v-for="(item, i) in plan.source.examples" :key="i">
          <span>{{ item.type }}</span><span>{{ item.title }}</span>
        </li>
      </ol>
      <p v-if="preview.questionCount > plan.source.examples.length" class="import-note">仅展示前 {{ plan.source.examples.length }} 道题。</p>
    </div>

    <div v-else class="import-input">
      <div class="import-fields" @keydown.esc.capture="escapeSelect($event, close)">
        <div>
          <label for="import-subject">目标科目</label>
          <ElSelect id="import-subject" v-model="subjectId" v-bind="selectDefaults" popper-class="import-options"
            :disabled="!!pending" filterable @change="bankId = ''">
            <ElOption label="按 JSON 匹配科目" value="" />
            <ElOption v-for="row in subjects" :key="row.id" :label="row.name + (row.isActive ? '' : '（停用）')" :value="row.id" />
          </ElSelect>
        </div>
        <div>
          <label for="import-bank">目标题库</label>
          <ElSelect id="import-bank" v-model="bankId" v-bind="selectDefaults" popper-class="import-options"
            :disabled="!targetSubject || !!pending" filterable>
            <ElOption label="按 JSON 匹配题库" value="" />
            <ElOption v-for="row in targetSubject?.banks" :key="row.id" :label="row.name + (row.isActive ? '' : '（停用）')" :value="row.id" />
          </ElSelect>
        </div>
      </div>
      <p v-if="!bankId" class="import-note">按 {{ subjectId ? 'unit.name' : 'subject.name 和 unit.name' }} 匹配，优先使用文件中的 ID，未匹配时将新建。</p>
      <input ref="file" hidden type="file" accept=".json,application/json" @change="pickFile" />
      <button
        class="import-drop" type="button" :class="{ dragging }" :disabled="!!pending"
        @click="file?.click()" @dragover.prevent="dragging = true" @dragleave="dragging = false"
        @drop.prevent="readFile($event.dataTransfer?.files)"
      >
        <FileJson v-if="fileName" :size="24" aria-hidden="true" />
        <UploadCloud v-else :size="24" aria-hidden="true" />
        <span v-if="fileName">{{ fileName }}</span>
        <span v-else><b>选择 JSON 文件</b> 或拖放到这里</span>
        <small>{{ pending === 'read' ? '读取中…' : fileName ? '更换文件' : 'UTF-8 · 最多 5 MB' }}</small>
      </button>

      <div class="import-tools">
        <label for="import-code">JSON 内容</label>
        <button type="button" :disabled="!!pending" @click="replaceText(importExample)">填入示例</button>
        <button type="button" :disabled="!sourceText || !!pending" @click="replaceText('')">清空</button>
      </div>
      <textarea
        id="import-code" ref="editor" v-model="sourceText" wrap="off" spellcheck="false"
        :readonly="!!pending" placeholder="粘贴包含 questions 数组的 JSON 对象，单道题也放进数组中。" @input="fileName = ''"
      ></textarea>
      <p class="import-note">有题目 ID 时按 ID 匹配。无 ID 时按题型和题干匹配，阅读理解按 passageId 和小题题干匹配。</p>
    </div>

    <template #footer>
      <p v-if="error" ref="alert" class="import-error" tabindex="-1" role="alert">{{ error }}</p>
      <label v-if="preview?.updatedCount" class="import-ack">
        <input v-model="acknowledged" type="checkbox" :disabled="!!pending" />
        同意覆盖 {{ preview.updatedCount }} 道已有题目的内容和答案
      </label>
      <div class="import-actions">
        <button type="button" :disabled="!!pending" @click="plan ? edit() : close()">{{ plan ? '返回修改' : '取消' }}</button>
        <button v-if="preview" type="button" class="primary" :disabled="!!pending || (preview.updatedCount > 0 && !acknowledged)" @click="save">
          <LoaderCircle v-if="pending" :size="16" aria-hidden="true" />
          {{ pending ? '正在导入…' : '确认导入 ' + preview.questionCount + ' 题' }}
        </button>
        <button v-else type="button" class="primary" :disabled="!!pending || !dirty" @click="showPreview">
          {{ pending === 'preview' ? '正在校验…' : '预览导入' }}
          <ArrowRight :size="16" aria-hidden="true" />
        </button>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
:global(.el-dialog.bank-import) {
  --el-color-primary: #285ce6;
  --el-text-color-primary: #18283f;
  --el-dialog-border-radius: 15px;
  --el-dialog-padding-primary: 0px;
  --import-pad: clamp(16px, 4vw, 28px);
  display: flex;
  flex-direction: column;
  max-height: 92vh;
  max-height: 94dvh;
  overflow: hidden;
}
:global(.bank-import .el-dialog__header) { padding: 23px var(--import-pad) 17px; }
:global(.bank-import .el-dialog__title) { font-size: 20px; font-weight: 650; }
:global(.bank-import .el-dialog__headerbtn) { top: 12px; right: 10px; }
:global(.bank-import .el-dialog__body) {
  min-height: 0;
  color: #18283f;
  overflow: auto;
  padding: 6px var(--import-pad) 21px;
  overscroll-behavior: contain;
  line-height: 1.55;
}
:global(.bank-import .el-dialog__footer) {
  border-top: 1px solid #e3e9f0;
  padding: 15px var(--import-pad);
}
.import-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.import-fields label, .import-tools label { display: block; font-weight: 550; }
.import-fields label { margin-bottom: 7px; }
.import-fields :deep(.el-select__wrapper) { min-height: 41px; border-radius: 8px; color: #18283f; }
:global(.import-options .el-select-dropdown__item) {
  height: auto;
  padding-block: 8px;
  line-height: 20px;
  overflow-wrap: anywhere;
  white-space: normal;
}
.import-note { font-size: 13px; color: #657489; margin: 8px 0 0; }
.import-input button, .import-actions button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 500;
  border: none;
  color: #285ce6;
  background: none;
  padding: 0;
  gap: 8px;
  cursor: pointer;
}
button:disabled { opacity: .55; cursor: not-allowed; }
button:focus-visible, input:focus-visible { outline: 3px solid #86abff; outline-offset: 2px; }
.import-input .import-drop {
  display: flex;
  width: 100%;
  border: 1px dashed #aec3ee;
  border-radius: 10px;
  padding: 24px 14px;
  background: #f6f9ff;
  margin-block: 19px 12px;
  color: #5d6d85;
  flex-wrap: wrap;
}
.import-drop.dragging, .import-drop:hover { background: #edf3ff; border-color: #285ce6; }
.import-drop > * { pointer-events: none; }
.import-drop svg, .import-drop b { color: #285ce6; font-weight: 550; }
.import-drop span { max-width: 100%; overflow-wrap: anywhere; }
.import-drop small { font-size: 12px; }
.import-tools, .import-actions { display: flex; align-items: center; gap: 14px; }
.import-tools label { margin-right: auto; }
.import-tools button { min-height: 40px; font-size: 13px; }
.import-tools button:enabled:hover { text-decoration: underline; }
.import-input textarea {
  display: block;
  width: 100%;
  height: clamp(130px, 24vh, 260px);
  resize: vertical;
  min-height: 110px;
  padding: 12px;
  margin: 0;
  border-radius: 8px;
  border: 1px solid #d4dce9;
  font: 13px/1.6 ui-monospace, Menlo, monospace;
  color: inherit;
  background: white;
  tab-size: 2;
}
.import-input textarea:focus { outline: 3px solid #e6edff; border-color: #285ce6; }
.import-actions { justify-content: flex-end; gap: 10px; }
.import-actions button {
  min-height: 41px;
  padding-inline: 18px;
  color: #293a53;
  border: 1px solid #d4dce9;
  border-radius: 8px;
}
.import-actions button:enabled:hover { background: #f2f6fb; }
.import-actions .primary { background: #285ce6; color: white; border-color: transparent; }
.import-actions .primary:enabled:hover { background: #1949c9; }
.import-error, .import-warning {
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  text-align: left;
  border-radius: 6px;
}
.import-error { background: #fef1f0; color: #ab3126; margin: 0 0 10px; max-height: 20dvh; overflow: auto; }
.import-warning { background: #fff7e7; color: #85520a; margin: 10px 0 0; }
.import-review:focus, .import-error:focus { outline: none; }
.import-result { display: flex; gap: 8px; align-items: center; color: #117457; margin: 0; }
.import-path { display: flex; align-items: center; gap: 7px; overflow-wrap: anywhere; margin: 13px 0; font-size: 18px; }
.import-path svg { flex: none; color: #718096; }
.import-path small { font-size: 12px; color: #285ce6; margin-left: 8px; white-space: nowrap; }
.import-counts { display: flex; flex-wrap: wrap; gap: 18px; margin: 0; }
.import-counts strong { font-size: 18px; }
.import-review h4 { font-size: 14px; margin: 23px 0 9px; }
.import-examples { margin: 0; padding: 0; list-style: none; border-top: 1px solid #e3e9f0; }
.import-examples li { display: grid; grid-template-columns: 70px minmax(0, 1fr); gap: 9px; padding-block: 12px; border-bottom: 1px solid #e3e9f0; }
.import-examples li span:first-child { color: #62738c; }
.import-examples li span:last-child { overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.import-ack { display: flex; gap: 9px; align-items: center; padding-bottom: 14px; text-align: left; color: #18283f; font-size: 14px; cursor: pointer; }
.import-ack input { margin: 0; width: 18px; height: 18px; accent-color: #285ce6; flex: none; }
@media (max-width: 530px) {
  .import-fields { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .import-input .import-drop { padding-block: 15px; margin-block: 14px 8px; }
  .import-input textarea { font-size: 16px; }
  .import-actions button { min-height: 44px; padding-inline: 12px; }
  .import-tools button { min-height: 44px; }
  .import-path { font-size: 16px; }
}
@media (prefers-reduced-motion: no-preference) {
  .import-actions .lucide-loader-circle { animation: import-spin 1s linear infinite; }
}
@keyframes import-spin { to { transform: rotate(360deg); } }
</style>
