<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import {
  Bold, Braces, Check, Code, Columns2, Eye, FileText, Heading2, Heading3, ImagePlus, Italic, Link2,
  List, ListOrdered, LoaderCircle, PencilLine, Quote, Redo2, Search, Sigma, Table2, Undo2, X
} from '@lucide/vue';
import { decodeMarkdownCode, renderMarkdown } from '../../utils/markdown';
import { imageFormats } from './documentImages';
import { useDocumentSource, type Tool } from './useDocumentSource';
import './document-editor.css';

const body = defineModel<string>({ required: true });
const props = defineProps<{ title: string; disabled: boolean; announcement?: boolean }>();
const emit = defineEmits<{ uploading: [value: boolean] }>();
const source = useTemplateRef('source');
const preview = useTemplateRef('preview');
const picker = useTemplateRef('picker');
const modes = [
  { key: 'edit', icon: PencilLine, label: '编辑' },
  { key: 'split', icon: Columns2, label: '分栏' },
  { key: 'preview', icon: Eye, label: '预览' }
] as const;
const mode = shallowRef<typeof modes[number]['key']>('split');
const dragging = shallowRef(false);
const synced = shallowRef(true);
const message = shallowRef('');
const { canUndo, canRedo, progress, error, run, focus, insertExample, insertImages, line, scrollFraction } =
  useDocumentSource(source, body, () => props.disabled);
const mod = /Mac|iPad|iPhone/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const groups = [
  [['undo', '撤销 ' + mod + 'Z', Undo2], ['redo', '重做 ' + mod + 'Shift+Z', Redo2]],
  [['heading', '二级标题', Heading2], ['subheading', '三级标题', Heading3],
    ['bold', '加粗 ' + mod + 'B', Bold], ['italic', '斜体 ' + mod + 'I', Italic]],
  [['bullet', '无序列表', List], ['number', '有序列表', ListOrdered], ['quote', '引用', Quote]],
  [['inline', '行内代码', Code], ['code', '代码块', Braces], ['math', '行内公式', Sigma],
    ['table', '表格', Table2], ['link', '链接 ' + mod + 'K', Link2]],
  [['search', '查找和替换 ' + mod + 'F', Search]]
] as const;

const rendered = shallowRef('');
const titleHtml = computed(() => renderMarkdown(props.title));
const tooLong = computed(() => !props.announcement && body.value.length > 100000);
watch(progress, value => emit('uploading', Boolean(value)), { flush: 'sync' });
watch([body, mode], ([value, layout], _, clean) => {
  if (layout === 'edit') return;
  const update = () => { rendered.value = renderMarkdown(value); };
  if (layout === 'preview' || value.length < 1200) update();
  else {
    const timer = setTimeout(update, 140);
    clean(() => clearTimeout(timer));
  }
}, { immediate: true });

async function editSource() {
  if (mode.value === 'preview') mode.value = 'split';
  await nextTick();
  focus();
}
defineExpose({ focus: editSource });

function execute(tool: Tool) {
  message.value = '';
  run(tool);
}
function sync() {
  if (!synced.value || mode.value !== 'split' || !preview.value) return;
  const el = preview.value;
  el.scrollTop = (el.scrollHeight - el.clientHeight) * scrollFraction();
}
async function addFiles(files?: FileList | null, point?: { x: number; y: number }) {
  if (!files?.length || props.disabled) return;
  if (progress.value) {
    error.value = '还有图片正在上传，请在上传完成后重新插入这批图片';
    return;
  }
  message.value = '';
  const list = Array.from(files);
  if (mode.value === 'preview') await editSource();
  await insertImages(list, point);
}
function choose(event: Event) {
  const input = event.target as HTMLInputElement;
  void addFiles(input.files);
  input.value = '';
}
function paste(event: ClipboardEvent) {
  const files = event.clipboardData?.files;
  if (!files?.length) return;
  event.preventDefault();
  event.stopPropagation();
  void addFiles(files);
}
function drag(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = 'copy';
  dragging.value = true;
}
function drop(event: DragEvent) {
  dragging.value = false;
  if (!event.dataTransfer?.files.length) return;
  event.preventDefault();
  event.stopPropagation();
  const inSource = source.value?.contains(event.target as Node);
  void addFiles(event.dataTransfer.files, inSource ? { x: event.clientX, y: event.clientY } : undefined);
}
function leave(event: DragEvent) {
  if (!(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) dragging.value = false;
}
async function copy(event: MouseEvent) {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-md-copy="code"]');
  if (!button) return;
  try {
    await navigator.clipboard.writeText(decodeMarkdownCode(button.dataset.code || ''));
    message.value = '代码已复制';
  } catch { error.value = '复制失败，请手动复制'; }
}
function failedImage(event: Event) {
  const img = event.target;
  if (img instanceof HTMLImageElement) img.classList.add('image-unavailable');
}
</script>

<template>
  <section class="md-document" :class="{ dragging }" :inert="disabled" aria-label="Markdown 文档编辑器"
    @paste.capture="paste" @dragover.capture="drag" @dragleave="leave" @drop.capture="drop">
    <div class="md-toolbar">
      <div v-if="mode !== 'preview'" class="md-tools" role="group" aria-label="格式工具">
        <div class="md-group" v-for="(items, index) in groups" :key="index">
          <button type="button" v-for="[key, label, icon] in items" :key="key" :title="label" :aria-label="label"
            :disabled="key === 'undo' && !canUndo || key === 'redo' && !canRedo"
            @mousedown.prevent @click="execute(key)">
            <component :is="icon" :size="17" aria-hidden="true" />
          </button>
        </div>
        <button class="md-image" type="button" title="插入图片，也可以粘贴或拖入图片" aria-label="插入图片"
          :disabled="!!progress" @mousedown.prevent @click="picker?.click()">
          <ImagePlus :size="17"/>插入图片
        </button>
      </div>
      <strong v-else class="md-preview-only"><Eye :size="16"/>文档预览</strong>
      <input hidden ref="picker" type="file" :accept="imageFormats" multiple @change="choose" />
      <div class="md-modes" role="group" aria-label="编辑器视图">
        <button v-for="item in modes" :key="item.key" type="button" :aria-pressed="mode === item.key"
          @click="mode = item.key">
          <component :is="item.icon" :size="15" aria-hidden="true"/>{{ item.label }}
        </button>
      </div>
    </div>

    <div class="md-panes" :class="mode">
      <div v-show="mode !== 'preview'" class="md-source" ref="source" @scroll.capture="sync" />
      <div v-show="mode !== 'edit'" class="md-preview" ref="preview" @click="copy" @error.capture="failedImage">
        <article v-if="body || title" class="admin-markdown-body">
          <div v-if="title" class="md-rendered-title" v-html="titleHtml" />
          <div v-html="rendered" />
        </article>
        <div v-if="!body" class="md-blank">
          <FileText :size="31" :stroke-width="1.5"/>
          <span>{{ mode === 'split' ? '在左侧输入，实时查看排版' : '还没有正文' }}</span>
          <button v-if="mode !== 'preview' && !announcement" type="button" @click="insertExample">插入示例文档</button>
        </div>
      </div>
      <div v-if="dragging" class="md-drop"><ImagePlus :size="26"/>松开鼠标插入图片</div>
    </div>

    <div class="md-status">
      <span v-if="tooLong" role="alert">正文超出 {{ body.length - 100000 }} 个字符</span>
      <span v-else-if="progress" role="status"><LoaderCircle class="md-spin" :size="15"/>{{ progress }}</span>
      <span v-else-if="error" role="alert">{{ error }}<button type="button" @click="error = ''" aria-label="关闭提示"><X :size="14"/></button></span>
      <span v-else-if="message" role="status"><Check :size="14"/>{{ message }}</span>
      <span v-else>可粘贴或拖入图片，单张最大 5 MB</span>
      <label v-if="mode === 'split'"><input type="checkbox" v-model="synced" @change="sync" />同步滚动</label>
      <span v-if="mode !== 'preview'">第 {{ line }} 行</span>
      <span>{{ body.length.toLocaleString() }} 字符</span>
    </div>
  </section>
</template>
