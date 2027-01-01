<script setup lang="ts">
import { computed, nextTick, shallowRef } from 'vue';
import { Copy, Plus, Trash2 } from '@lucide/vue';
import ChoiceOptions from './ChoiceOptions.vue';
import { readingDraft, type ReadingDraft } from './questionDraft';

const items = defineModel<ReadingDraft[]>({ required: true });
const index = defineModel<number>('index', { required: true });
const current = computed(() => items.value[index.value]);
const removing = shallowRef(false);

function update(changes: Partial<ReadingDraft>) {
  items.value = items.value.map((row, i) => i === index.value ? { ...row, ...changes } : row);
}

async function select(i: number) {
  index.value = i;
  removing.value = false;
  await nextTick();
  document.getElementById('qe-reading-stem')?.focus();
}

function add(copy = false) {
  const row = copy
    ? { ...current.value, id: undefined, options: current.value.options.map(option => ({ ...option })) }
    : readingDraft();
  const next = [...items.value, row];
  items.value = next;
  void select(next.length - 1);
}

function remove() {
  const remaining = items.value.filter((_, i) => i !== index.value);
  items.value = remaining;
  void select(Math.min(index.value, remaining.length - 1));
}
</script>

<template>
  <section class="qe-questions" aria-label="阅读小题">
    <div class="qe-heading">
      <strong>阅读小题（{{ items.length }}）</strong>
      <button type="button" class="qe-link" :disabled="items.length >= 100" @click="add()">
        <Plus :size="16" aria-hidden="true" /> 添加小题
      </button>
    </div>
    <div class="numbers" role="group" aria-label="切换小题">
      <button v-for="(_, i) in items" :key="i" type="button" :aria-pressed="i === index"
        :aria-label="'小题 ' + (i + 1)" @click="select(i)">{{ i + 1 }}</button>
    </div>
    <div class="qe-heading">
      <label for="qe-reading-stem">第 {{ index + 1 }} 题</label>
      <button type="button" class="qe-link duplicate" :disabled="items.length >= 100" @click="add(true)">
        <Copy :size="14" aria-hidden="true"/>复制
      </button>
      <button type="button" class="qe-link qe-remove" :disabled="items.length <= 1" @click="removing = !removing">
        <Trash2 :size="14" aria-hidden="true"/>删除
      </button>
    </div>
    <div v-if="removing" class="remove-warning" role="alert">
      <span>移除第 {{ index + 1 }} 道小题？保存整篇后生效。</span>
      <button type="button" class="qe-link" @click="removing = false">取消</button>
      <button type="button" class="qe-link qe-remove" @click="remove">确认移除</button>
    </div>
    <textarea id="qe-reading-stem" class="qe-input" rows="2" maxlength="100000" placeholder="请输入小题题干"
      :value="current.readingQuestion" @input="update({ readingQuestion: ($event.target as HTMLTextAreaElement).value })" />
    <ChoiceOptions class="sub-field" :model-value="current.options" @update:model-value="update({ options: $event })" />
    <label class="sub-field qe-field">
      本题解析
      <textarea class="qe-input" rows="3" maxlength="500000" placeholder="选填"
        :value="current.explanation" @input="update({ explanation: ($event.target as HTMLTextAreaElement).value })" />
    </label>
  </section>
</template>

<style scoped>
.qe-questions { border-top: 1px solid var(--qe-line); padding-top: 15px; }
.numbers { display: flex; gap: 7px; flex-wrap: wrap; margin-bottom: 15px; }
.numbers button { min-width: 36px; min-height: 36px; font-size: 14px; border-radius: 7px; background: #f3f6fb; }
.numbers button[aria-pressed=true] { background: var(--qe-blue); color: white; }
.numbers button[aria-pressed=false]:hover { background: #e4ebfa; }
.duplicate { margin-left: auto; }
.remove-warning { color: #a03731; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 10px; }
.sub-field { margin-top: 22px; }
</style>
