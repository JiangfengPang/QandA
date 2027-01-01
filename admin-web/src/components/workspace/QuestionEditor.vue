<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { Check, ChevronRight, FileText, Maximize2, Minimize2, X } from '@lucide/vue';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElOption, ElSelect } from 'element-plus/es/components/select/index';
import { api } from '../../api/request';
import { dismissScrolledSelect, escapeSelect, selectDefaults } from '../admin/selectDefaults';
import QuestionKind from './QuestionKind.vue';
import { questionTypes, type BankNode, type QuestionRow, type QuestionType, type SubjectNode } from './types';
import { DraftProblem, maxShortAnswerLength, questionDraft, questionPayload, readingDraft } from './questionDraft';
import ChoiceOptions from './ChoiceOptions.vue';
import BlankAnswers from './BlankAnswers.vue';
import ReadingQuestions from './ReadingQuestions.vue';
import './question-editor.css';

const MarkdownDocument = defineAsyncComponent(() => import('./MarkdownDocument.vue'));

const props = defineProps<{ bank: BankNode; subject: SubjectNode; question?: QuestionRow; startType?: QuestionType }>();
const emit = defineEmits<{ close: []; saved: [] }>();

// Freeze the destination for this edit, even when the catalog refreshes in the background.
const { bank, subject, question } = props;
const panel = useTemplateRef('panel');
const draft = ref(questionDraft(question));
if (!question && props.startType) draft.value.type = props.startType;
const index = shallowRef(0);
const loading = shallowRef(false);
const loadError = shallowRef('');
const pending = shallowRef(false);
const problem = shallowRef('');
const discarding = shallowRef(false);
const isReading = computed(() => draft.value.type === 'reading');
const isDocument = computed(() => draft.value.type === 'python');
const wide = shallowRef(false);
const uploading = shallowRef(false);
const editor = useTemplateRef('editor');
const isChoice = computed(() => ['single', 'multiple'].includes(draft.value.type));
const referenceLength = computed(() => draft.value.reference.trim().length);
const disabled = computed(() => loading.value || pending.value || !!loadError.value || discarding.value);
const title = computed(() => isDocument.value ? (question ? '编辑文档' : '新建文档') : (question ? '编辑题目' : '新增题目'));
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ S' : 'Ctrl S';
const controller = new AbortController();
let initial = JSON.stringify(draft.value);
let originalQuestions: Pick<QuestionRow, 'id' | 'updatedAt'>[] = [];

async function loadPassage() {
  if (question?.type !== 'reading') return;
  loading.value = true;
  loadError.value = '';
  try {
    if (!String(question.rawJson?.passageId ?? '').trim()) throw new Error('阅读材料缺少短文 ID，请检查导入数据。');
    const rows = await api.get<QuestionRow[]>(
      '/admin/reading-passages/' + encodeURIComponent(draft.value.passageId) + '?bankId=' + encodeURIComponent(bank.id),
      { signal: controller.signal }
    );
    const position = rows.findIndex(row => row.id === question.id);
    if (position < 0) throw new Error('这道小题已变更，请关闭后刷新题库。');
    originalQuestions = rows.map(({ id, updatedAt }) => ({ id, updatedAt }));
    draft.value = questionDraft(rows[position]);
    draft.value.reading = rows.map(readingDraft);
    index.value = position;
    initial = JSON.stringify(draft.value);
  } catch (error) {
    if (!controller.signal.aborted) loadError.value = error instanceof Error ? error.message : '短文加载失败';
  } finally {
    loading.value = false;
  }
}

function dirty() {
  return JSON.stringify(draft.value) !== initial;
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (!pending.value && !uploading.value && !dirty()) return;
  event.preventDefault();
  event.returnValue = true;
}

function leave() {
  if (pending.value || uploading.value) return false;
  return !dirty() || window.confirm('题目尚未保存，确定放弃修改并离开吗？');
}

function close() {
  if (pending.value) return;
  if (discarding.value) {
    discarding.value = false;
  } else if (!dirty() && !uploading.value) {
    emit('close');
  } else {
    discarding.value = true;
    void nextTick(() => panel.value?.querySelector<HTMLButtonElement>('.qe-keep')?.focus());
  }
}

function resetProblem() {
  problem.value = '';
  panel.value?.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
}

async function save() {
  if (disabled.value || uploading.value) return;
  resetProblem();
  pending.value = true;
  try {
    const payload = questionPayload(draft.value, bank.id, question);
    if (isReading.value) await api.post('/admin/reading-passages', { ...payload, expected: originalQuestions });
    else if (question) await api.put('/admin/questions/' + question.id, payload);
    else await api.post('/admin/questions', payload);
    initial = JSON.stringify(draft.value);
    ElMessage.success(isDocument.value ? '文档已保存' : isReading.value ? '阅读理解已保存' : '题目已保存');
    emit('saved');
  } catch (error) {
    problem.value = error instanceof Error ? error.message : '保存失败，请重试';
    if (error instanceof DraftProblem) {
      if (error.itemIndex !== undefined) index.value = error.itemIndex;
      pending.value = false;
      await nextTick();
      if (error.field === 'markdown') await editor.value?.focus();
      const field = document.getElementById('qe-' + error.field);
      field?.setAttribute('aria-invalid', 'true');
      field?.focus();
      field?.scrollIntoView({ block: 'nearest' });
    }
  } finally {
    pending.value = false;
  }
}

function shortcutSave(event: KeyboardEvent) {
  if (event.isComposing || (!event.ctrlKey && !event.metaKey) || event.key.toLowerCase() !== 's') return;
  event.preventDefault();
  void save();
}

function enterBody(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  void editor.value?.focus();
}

watch(() => draft.value.markdown, () => {
  if (problem.value) resetProblem();
});

watch(() => draft.value.type, type => {
  resetProblem();
  wide.value = false;
  if (type === 'single' && draft.value.options.filter(row => row.correct).length > 1) {
    draft.value.options.forEach(row => { row.correct = false; });
  }
});

onBeforeRouteLeave(leave);
onBeforeRouteUpdate(leave);
onMounted(() => {
  panel.value?.showModal();
  window.addEventListener('beforeunload', beforeUnload);
  void loadPassage();
});

onBeforeUnmount(() => {
  controller.abort();
  panel.value?.close();
  window.removeEventListener('beforeunload', beforeUnload);
});
</script>

<template>
  <Teleport to="body">
    <dialog ref="panel" class="qe-panel" :class="{ 'qe-document': isDocument, wide }" aria-labelledby="qe-title" @cancel.prevent="close"
      @click.self="close" @keydown="shortcutSave">
      <form @submit.prevent="save" novalidate @input="resetProblem">
        <header class="qe-header">
          <FileText v-if="isDocument" class="qe-doc-icon" :size="22"/>
          <div>
            <h2 id="qe-title">{{ title }}</h2>
            <div class="qe-path">
              <span :title="subject.name">{{ subject.name }}</span><ChevronRight :size="14" aria-hidden="true" />
              <span :title="bank.name">{{ bank.name }}</span>
            </div>
          </div>
          <button v-if="isDocument" type="button" class="qe-icon" :title="wide ? '退出全屏' : '全屏编辑'" :aria-label="wide ? '退出全屏' : '全屏编辑'" @click="wide = !wide">
            <component :is="wide ? Minimize2 : Maximize2" :size="17" />
          </button>
          <button type="button" class="qe-icon" :aria-label="isDocument ? '关闭文档编辑' : '关闭题目编辑'" :disabled="pending" @click="close">
            <X :size="20" aria-hidden="true" />
          </button>
        </header>
        <div class="qe-scroll" @scroll="dismissScrolledSelect">
          <p v-if="loading" role="status">正在加载原文与全部小题…</p>
          <div v-else-if="loadError" role="alert">
            <p>{{ loadError }}</p>
            <button type="button" class="qe-button" @click="loadPassage">重新加载</button>
          </div>
          <fieldset v-else :disabled="disabled" class="qe-body">
            <div class="qe-properties">
              <div class="qe-field">
                <label for="qe-type">题型</label>
                <!-- Keep the options inside the modal's top layer, outside the scrolling form. -->
                <ElSelect id="qe-type" v-model="draft.type" class="qe-type" v-bind="selectDefaults"
                  :append-to="panel ?? undefined" :disabled="disabled || question?.type === 'reading' || uploading"
                  @keydown.esc.capture="escapeSelect($event, close)">
                  <template #label><QuestionKind :type="draft.type" /></template>
                  <ElOption v-for="(name, type) in questionTypes" :key="type" :value="type" :label="name"
                    :disabled="!!question && type === 'reading'">
                    <QuestionKind :type="type" />
                  </ElOption>
                </ElSelect>
              </div>
              <label v-if="isDocument" class="qe-field">显示标签
                <input class="qe-input" v-model="draft.typeLabel" maxlength="40" placeholder="默认显示 Markdown 文档" />
              </label>
              <label class="qe-field">{{ isReading ? '每题分值' : '分值' }}
                <input id="qe-score" class="qe-input" v-model.number="draft.score" type="number"
                  min="0" max="10000" step="any" inputmode="decimal" />
              </label>
            </div>
            <textarea v-if="isDocument" id="qe-stem" v-model="draft.stem" class="qe-doc-title" rows="1"
              placeholder="输入文档标题" aria-label="文档标题" @keydown.enter.exact="enterBody" />
            <label v-else class="qe-field">{{ isReading ? '总题干' : '题干' }}
              <textarea id="qe-stem" class="qe-input" v-model="draft.stem" :rows="isReading ? 2 : 3"
                :placeholder="isReading ? '请输入阅读要求' : '请输入题干'" :autofocus="!question" />
            </label>
            <ChoiceOptions v-if="isChoice" v-model="draft.options" :multiple="draft.type === 'multiple'" />
            <section v-else-if="draft.type === 'judge'">
              <div class="qe-heading"><strong>正确答案</strong></div>
              <div class="qe-judge">
                <label v-for="(name, key) in { A: '正确', B: '错误' }" :key="key">
                  <input :id="key === 'A' ? 'qe-judge' : undefined" name="judge" type="radio"
                    v-model="draft.judge" :value="key" />{{ name }}
                </label>
              </div>
            </section>
            <BlankAnswers v-else-if="draft.type === 'fill'" v-model="draft.blanks" />
            <section v-else-if="draft.type === 'short'">
              <div class="qe-heading">
                <label for="qe-reference">参考答案</label>
                <span :class="referenceLength > maxShortAnswerLength ? 'qe-warning' : 'qe-muted'">
                  {{ referenceLength }} / {{ maxShortAnswerLength }}
                </span>
              </div>
              <textarea id="qe-reference" v-model="draft.reference" class="qe-input" rows="6" required
                aria-describedby="qe-reference-hint" placeholder="输入参考答案，可分行列出答题要点" />
              <div class="qe-after qe-muted" id="qe-reference-hint">学生可查看参考答案和解析，简答题不计入正确率。</div>
            </section>
            <MarkdownDocument v-else-if="isDocument" ref="editor" v-model="draft.markdown" :title="draft.stem"
              :disabled="disabled" @uploading="uploading = $event" />
            <template v-else-if="isReading">
              <label class="qe-field">阅读原文
                <textarea id="qe-passage" class="qe-input" rows="5" v-model="draft.passage"
                  placeholder="粘贴同组小题共用的短文" maxlength="500000" />
              </label>
              <ReadingQuestions v-model="draft.reading" v-model:index="index" />
            </template>
            <details v-if="isDocument && (question?.explanation || draft.explanation)" class="qe-doc-notes">
              <summary>原题解析</summary>
              <textarea class="qe-input" aria-label="原题解析" v-model="draft.explanation" maxlength="500000" rows="2" />
            </details>
            <label v-if="!isReading && !isDocument" class="qe-field">解析
              <textarea class="qe-input" v-model="draft.explanation" maxlength="500000" rows="3" placeholder="选填，写下解题思路" />
            </label>
          </fieldset>
        </div>
        <footer class="qe-footer">
          <template v-if="discarding">
            <span class="qe-warning" role="alert">尚未保存，放弃本次修改？</span>
            <button type="button" class="qe-button qe-keep" @click="close">继续编辑</button>
            <button type="button" class="qe-button danger" @click="emit('close')">放弃修改</button>
          </template>
          <template v-else>
            <span v-if="problem" role="alert" class="qe-warning">{{ problem }}</span>
            <span v-else-if="!subject.isActive || !bank.isActive" class="qe-muted">启用科目与题库后学生可见</span>
            <span v-else class="qe-muted qe-shortcut">{{ shortcut }} 保存</span>
            <button type="button" class="qe-button" :disabled="pending" @click="close">取消</button>
            <button type="submit" class="qe-button primary" :disabled="disabled || uploading">
              <Check :size="17" aria-hidden="true" />
              {{ pending ? '保存中…' : uploading ? '图片上传中…' : isDocument ? '保存文档' : isReading ? '保存整篇' : '保存题目' }}
            </button>
          </template>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>
