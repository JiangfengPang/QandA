<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { ArrowUp, Check, ChevronRight, Copy, Lightbulb, ListOrdered, MessageCircleQuestion, RotateCcw, Sparkles, Square, X } from '@lucide/vue';
import { request, ApiError } from '../../api/request';
import { normalizeOptions, type QuestionOption } from '../../utils/question';
import { useAuthStore } from '../../stores/auth';
import { streamTutor, type Mode, type Turn } from '../../utils/tutor';
import { copyTextToClipboard } from '../../utils/clipboard';
import PythonMarkdown from '../PythonMarkdown.vue';

const props = defineProps<{ questionId: string; type: string; stem: string; options?: QuestionOption[]; selected?: string; correct?: boolean; answered?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore();
const turns = ref<Turn[]>([]);
const loading = ref(true);
const historyError = ref(false);
const more = ref(false);
const page = new AbortController();
const dialog = ref<HTMLDialogElement>();
const content = ref<HTMLElement>();
const draft = ref('');
const copied = ref(-1);
const active = shallowRef<AbortController>();
const prompts = computed(() => {
  const suggestions: { mode: Mode; title: string; icon: typeof Sparkles; detail: string }[] = [];
  if (props.correct === false && props.selected) suggestions.push({
    mode: 'mistake', title: '我错在哪？', icon: MessageCircleQuestion, detail: props.type === 'multiple' ? '区分错选和漏选，逐项分析原因'
      : props.type === 'judge' ? '找出决定正误的关键词' : '对照你的答案，找出遗漏的条件'
  });
  if (!props.answered) suggestions.push({
    mode: 'hint', title: '给我一点提示', icon: Lightbulb, detail: '只说下一步怎么想，先不揭晓答案'
  });
  suggestions.push({ mode: 'explain', title: '一步步讲解', icon: ListOrdered,
    detail: props.type === 'multiple' ? '逐项说明为什么该选或不该选'
      : props.type === 'judge' ? '说明判断依据，纠正错误表述' : '从题目条件出发，推导出答案' },
  { mode: 'example', title: '举个例子', icon: Sparkles, detail: '用一个熟悉的场景解释原理' });
  return suggestions;
});
let follow = true;
let frame = 0;
function scrollEnd() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (follow && content.value) content.value.scrollTop = content.value.scrollHeight;
  });
}
function onScroll() {
  const el = content.value!;
  follow = el.scrollHeight - el.clientHeight - el.scrollTop < 48;
}
async function loadHistory() {
  const before = turns.value[0]?.id;
  loading.value = true;
  historyError.value = false;
  try {
    const query = new URLSearchParams({ questionId: props.questionId });
    if (before) query.set('before', String(before));
    const result = await request<{ turns: Turn[]; more: boolean }>('/practice/tutor/history?' + query, { signal: page.signal });
    if (page.signal.aborted) return;
    const el = content.value;
    const previous = el ? el.scrollHeight - el.scrollTop : 0;
    copied.value = -1;
    turns.value.unshift(...result.turns);
    more.value = result.more;
    loading.value = false;
    await nextTick();
    if (el && before) el.scrollTop = el.scrollHeight - previous;
    else scrollEnd();
  } catch (error) {
    if (error instanceof ApiError && error.code === 'TUTOR_DISABLED' && auth.user) auth.user.aiTutorEnabled = false;
    historyError.value = true;
  } finally {
    loading.value = false;
  }
}
// Keep Chinese punctuation outside the bold delimiters for Markdown emphasis.
function lessonText(text: string) {
  return text.replace(/\*\*([^*\n]+)([：。！？；，])\*\*/g, '**$1**$2');
}
const formatTime = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
function stop() {
  active.value?.abort();
}
function close() {
  stop();
  dialog.value?.close();
  emit('close');
}
function resize() {
  const viewport = window.visualViewport;
  if (!dialog.value || !viewport) return;
  dialog.value.style.setProperty('--vh', viewport.height + 'px');
  dialog.value.style.setProperty('--top', viewport.offsetTop + 'px');
  scrollEnd();
}
onMounted(() => {
  dialog.value?.showModal();
  void loadHistory();
  resize();
  window.visualViewport?.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('scroll', resize);
});
onBeforeUnmount(() => {
  page.abort();
  stop();
  dialog.value?.close();
  cancelAnimationFrame(frame);
  window.visualViewport?.removeEventListener('resize', resize);
  window.visualViewport?.removeEventListener('scroll', resize);
});
async function ask(mode: Mode, text: string, retry = false) {
  if (active.value || loading.value || !text.trim()) return;
  copied.value = -1;
  const controller = new AbortController();
  active.value = controller;
  turns.value.push({ ask: text.trim(), reply: '', mode });
  const turn = turns.value[turns.value.length - 1];
  if (mode === 'ask' && !retry) draft.value = '';
  const context = content.value?.querySelector('details');
  if (context) context.open = false;
  follow = true;
  scrollEnd();
  try {
    const saved = await streamTutor({ questionId: props.questionId, mode, text: turn.ask, selected: props.selected },
      controller.signal, chunk => { turn.reply += chunk; scrollEnd(); },
      () => { if (auth.user) auth.user.aiTutorEnabled = false; });
    Object.assign(turn, saved);
  } catch (error) {
    if (controller.signal.aborted) turn.stopped = true;
    else turn.error = error instanceof Error && /[一-龥]/.test(error.message) ? error.message : '连接中断，请检查网络后重试';
  } finally {
    active.value = undefined;
    await nextTick();
    if (dialog.value) scrollEnd();
  }
}
async function copy(i: number) {
  if (await copyTextToClipboard(turns.value[i].reply)) {
    copied.value = i;
    setTimeout(() => { if (copied.value === i) copied.value = -1; }, 1600);
  }
}
</script>

<template>
  <dialog ref="dialog" class="tutor" aria-label="AI 讲题" @cancel.prevent="close" @keydown.stop @click.self="close">
    <div class="sheet">
      <header>
        <span class="mark"><Sparkles :size="20" /></span>
        <strong>AI 讲题</strong>
        <span v-if="turns.at(-1)?.id && !active && !historyError" class="saved">已保存到账号</span>
        <button type="button" aria-label="关闭讲题" autofocus @click="close"><X :size="21" /></button>
      </header>
      <div ref="content" class="conversation" @scroll.passive="onScroll">
        <details v-if="stem" class="context">
          <summary><span>{{ stem }}</span><ChevronRight :size="16" /></summary>
          <p>{{ stem }}</p>
          <p v-for="item in normalizeOptions(options || [])" :key="item.key">{{ item.keyLabel }}. {{ item.text }}</p>
          <p v-if="selected" class="my-choice">你的作答　{{ selected }}</p>
        </details>
        <div v-if="loading || historyError || more" class="history">
          <span v-if="loading" role="status">正在读取对话…</span>
          <button v-else :disabled="!!active" @click="loadHistory">{{ historyError ? '历史读取失败，点此重试' : '查看更早的对话' }}</button>
        </div>
        <template v-if="!loading && !turns.length">
          <h2>想从哪里开始？</h2>
          <div class="choices">
            <button v-for="p in prompts" :key="p.mode" @click="ask(p.mode,p.title)">
              <component :is="p.icon" :size="21" />
              <span><b>{{ p.title }}</b><small>{{ p.detail }}</small></span>
              <ChevronRight :size="17" />
            </button>
          </div>
          <p class="notice">对话随账号保存。提问时，本题、相关作答和最近对话会发送给 DeepSeek，请勿输入个人隐私。</p>
        </template>
        <section v-for="(turn,i) in turns" :key="i" class="turn">
          <time v-if="turn.createdAt" :datetime="turn.createdAt">{{ formatTime.format(new Date(turn.createdAt)) }}</time>
          <div class="ask">{{ turn.ask }}</div>
          <div v-if="active && i===turns.length-1" class="writing">
            <span v-if="!turn.reply" role="status">正在读题…</span>{{ turn.reply }}
          </div>
          <PythonMarkdown v-else-if="turn.reply" class="explanation" :markdown="lessonText(turn.reply)" text-only />
          <div v-if="!active || i!==turns.length-1" class="tools">
            <span v-if="turn.error" role="alert">{{ turn.error }}</span>
            <span v-if="turn.stopped">已停止</span>
            <button v-if="turn.reply" @click="copy(i)"><Check v-if="copied===i" :size="14" /><Copy v-else :size="14" />{{ copied===i ? '已复制' : '复制' }}</button>
            <button v-if="i===turns.length-1" @click="ask(turn.mode,turn.ask,true)"><RotateCcw :size="14" />{{ turn.error || turn.stopped ? '重试' : '重新讲解' }}</button>
          </div>
        </section>
      </div>
      <footer>
        <div v-if="turns.length && !active && !loading" class="quick">
          <button v-for="p in prompts.filter(p=>p.mode!==turns.at(-1)?.mode)" :key="p.mode" @click="ask(p.mode,p.title)">{{ p.mode === 'hint' ? '给点提示' : p.mode === 'explain' ? '分步讲解' : p.title }}</button>
          <button @click="ask('ask','用一句话总结这道题的关键')">总结要点</button>
        </div>
        <form @submit.prevent="ask('ask',draft)">
          <textarea v-model="draft" rows="1" maxlength="1000" aria-label="向 AI 提问" :placeholder="turns.length ? '继续追问…' : '输入你不理解的地方…'"
            @keydown.enter.exact="!$event.isComposing && ($event.preventDefault(), !active && ask('ask',draft))" />
          <button v-if="active" type="button" aria-label="停止生成" @click="stop"><Square :size="14" fill="currentColor" /></button>
          <button v-else type="submit" aria-label="发送" :disabled="loading || !draft.trim()"><ArrowUp :size="21" /></button>
        </form>
        <small>由 DeepSeek 生成，重要结论请核对</small>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
.tutor {
  --vh: 100dvh; --top: 0px;
  position: fixed; inset: var(--top) 0 auto auto; margin: 0;
  width: min(492px, 100vw); height: var(--vh); max-height: none; max-width: none;
  padding: 0; border: none; background: transparent; color: #192743;
  font: 16px/1.65 var(--qx-font-sans); text-align: left;
}
.tutor::backdrop { background: #0f1b3659; }
.sheet {
  display: flex; flex-direction: column; height: 100%; overflow: hidden;
  background: linear-gradient(155deg,#eff4ff,white 24%);
}
button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 0; padding: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
button:focus-visible,summary:focus-visible { outline: 2px solid #587df0; outline-offset: 2px; }
header { display: flex; align-items: center; gap: 10px; padding: 18px 22px 12px; font-size: 18px; }
.mark,form button { display: grid; place-items: center; width: 34px; height: 34px; color: white; background: linear-gradient(135deg,#235ce7,#7460e9); border-radius: 11px; flex: none; }
.saved { font-size: 12px; color: #677796; }
header button { margin-left: auto; width: 36px; height: 36px; color: #455776; border-radius: 50%; }
.conversation { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 6px 22px 20px; overflow-wrap: anywhere; }
.context { padding: 8px 0 13px; border-bottom: 1px solid #e6ebf5; color: #516382; font-size: 14px; }
summary { display: flex; align-items: center; gap: 12px; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
summary svg { flex: none; }
details[open] svg { transform: rotate(90deg); }
details[open] summary span { display: none; }
details[open] summary::before { content: '本题内容'; flex: 1; }
p,h2 { margin: 0; }
.context p { white-space: pre-wrap; margin-top: 8px; }
.my-choice { color: #3455bb; font-weight: 550; }
h2 { font-size: 22px; font-weight: 600; margin: clamp(18px,5vh,52px) 0 14px; }
.choices button { display: flex; width: 100%; padding: 15px 4px; text-align: left; gap: 14px; border-bottom: 1px solid #ebeff7; }
.choices button:hover, header button:hover { background: #f3f6ff; }
.choices button>svg:first-child { color: #365edb; flex: none; }
.choices span { flex: 1; }
.choices b { font-weight: 550; }
.choices small { display: block; font-size: 13px; color: #65728a; }
.choices button>svg:last-child { color: #8696b1; }
.notice { font-size: 12px; margin-top: 18px; color: #687792; }
.turn { padding-top: 18px; }
.history, time { display: block; color: #667896; font-size: 12px; text-align: center; padding-block: 6px; }
.history button { padding: 7px 14px; color: #3655b7; font-size: 14px; }
.conversation { overflow-anchor: none; }
.ask { width: fit-content; max-width: 90%; margin: 0 0 14px auto; background: #eaf0ff; color: #234da9; padding: 9px 14px; border-radius: 16px 16px 4px 16px; white-space: pre-wrap; }
.writing { white-space: pre-wrap; }
.writing::after { content: ''; display: inline-block; width: 7px; height: 7px; margin-left: 5px; background: #4466df; border-radius: 50%; }
.explanation,.writing { color: #21314d; font: 400 16px/1.85 var(--qx-font-sans); overflow-wrap: anywhere; }
.explanation :deep(:is(h1,h2,h3,h4)) { font-size: 17px; margin: 16px 0 6px; }
.explanation :deep(p) { margin: 8px 0; }
.explanation :deep(ol),.explanation :deep(ul) { padding-left: 1.4em; margin: 8px 0; }
.explanation :deep(ul) { list-style: disc; }
.explanation :deep(ol) { list-style: decimal; }
.explanation :deep(pre),.explanation :deep(table) { display: block; max-width: 100%; overflow: auto; }
.tools { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 18px; color: #65728a; font-size: 13px; }
.tools button { min-height: 36px; }
.tools span[role=alert] { color: #b63c43; }
footer { padding: 10px 20px max(12px,env(safe-area-inset-bottom)); background: white; }
.quick { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin-bottom: 10px; }
.quick button { white-space: nowrap; padding: 7px 9px; border-radius: 20px; background: #eff3ff; color: #3455bb; font-size: 13px; }
form { display: flex; align-items: flex-end; gap: 8px; padding: 8px 9px 8px 14px; border: 1px solid #cbd6ed; border-radius: 17px; }
form:focus-within { border-color: #6480e6; }
textarea { flex: 1; min-width: 0; resize: none; font: 16px/24px var(--qx-font-sans); background: none; color: inherit; outline: none; border: 0; padding: 5px 0; field-sizing: content; max-height: 108px; }
form button { border-radius: 50%; }
form button:disabled { background: #dce4f5; color: #657898; cursor: default; }
footer small { display: block; text-align: center; color: #6b7991; margin-top: 9px; font-size: 11px; }
@media(max-width:720px) {
  .tutor { width: 100vw; height: min(88dvh, var(--vh)); top: calc(var(--top) + var(--vh) - min(88dvh, var(--vh))); border-radius: 24px 24px 0 0; }
  header { padding: 14px 16px 8px 20px; }
  .conversation { padding-inline: 20px; }
  footer { padding-inline: 16px; }
}
@media(prefers-reduced-motion:no-preference) {
  .sheet { animation: present .22s ease-out; }
  @keyframes present { from { opacity: .5; transform: translateY(18px); } }
}
</style>
