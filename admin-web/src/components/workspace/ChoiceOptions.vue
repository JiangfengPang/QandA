<script setup lang="ts">
import { computed, nextTick } from 'vue';
import { Plus, X } from '@lucide/vue';
import { nextOptionLabel, type OptionDraft } from './questionDraft';

const rows = defineModel<OptionDraft[]>({ required: true });
const { multiple = false } = defineProps<{ multiple?: boolean }>();
const answers = computed(() => rows.value.filter(row => row.correct).map(row => row.label).join('、'));

function edit(index: number, field: 'label' | 'content', event: Event) {
  const input = event.target as HTMLInputElement | HTMLTextAreaElement;
  const text = field === 'label' && /^[a-z]$/.test(input.value) ? input.value.toUpperCase() : input.value;
  rows.value = rows.value.map((row, i) => i === index ? { ...row, [field]: text } : row);
}

function choose(index: number) {
  rows.value = rows.value.map((row, i) => ({
    ...row,
    correct: multiple ? (index === i ? !row.correct : row.correct) : i === index
  }));
}

async function add() {
  const i = rows.value.length;
  rows.value = [...rows.value, { label: nextOptionLabel(rows.value), content: '', correct: false }];
  await nextTick();
  document.getElementById('qe-option-' + i)?.focus();
}
</script>

<template>
  <section aria-label="答案选项">
    <div class="qe-heading">
      <strong>选项与答案</strong>
      <span class="qe-muted">{{ answers ? '正确答案　' + answers : multiple ? '勾选所有正确答案' : '点选一个正确答案' }}</span>
    </div>
    <div v-for="(row, i) in rows" :key="i" class="qe-choice" :class="{ selected: row.correct }">
      <label class="qe-pick">
        <input
          :id="'qe-correct-' + i" name="correct-option" :type="multiple ? 'checkbox' : 'radio'"
          :checked="row.correct" :aria-label="'将选项 ' + row.label + ' 设为正确答案'" @change="choose(i)"
        />
      </label>
      <input
        :id="'qe-key-' + i" class="qe-option-key" :aria-label="'第 ' + (i + 1) + ' 项标识'"
        :value="row.label" maxlength="20" @input="edit(i, 'label', $event)"
      />
      <textarea
        :id="'qe-option-' + i" :aria-label="'选项 ' + row.label + ' 的内容'" placeholder="输入选项内容"
        rows="1" maxlength="100000" :value="row.content" @input="edit(i, 'content', $event)"
      />
      <button
        type="button" class="qe-icon qe-remove" :aria-label="'删除选项 ' + row.label" :disabled="rows.length <= 2"
        @click="rows = rows.filter((_, index) => i !== index)"
      ><X :size="16" aria-hidden="true" /></button>
    </div>
    <div class="qe-after">
      <button type="button" class="qe-link" :disabled="rows.length >= 100" @click="add">
        <Plus :size="16" aria-hidden="true" /> 添加选项
      </button>
      <span class="qe-muted">未填内容的选项将忽略</span>
    </div>
  </section>
</template>

<style scoped>
.qe-choice {
  display: grid;
  grid-template-columns: 42px 40px minmax(0, 1fr) 40px;
  align-items: center;
  margin-top: 9px;
  border: 1px solid var(--qe-border);
  border-radius: 8px;
}
.qe-choice.selected { border-color: #95cdbc; background: #f1fbf7; }
.qe-choice:focus-within { border-color: var(--qe-blue); box-shadow: 0 0 0 3px #285ce613; }
.qe-pick { align-self: stretch; display: grid; place-items: center; cursor: pointer; }
.qe-pick input { width: 17px; height: 17px; margin: 0; accent-color: #128562; cursor: pointer; }
.qe-option-key {
  width: 100%;
  border: 0;
  border-right: 1px solid var(--qe-border);
  background: transparent;
  font-weight: 600;
  text-align: center;
  color: inherit;
}
.selected .qe-option-key { color: #087454; }
.qe-choice textarea {
  width: 100%;
  min-height: 44px;
  max-height: 190px;
  border: 0;
  outline: none;
  padding: 11px 12px;
  line-height: 22px;
  background: transparent;
  color: inherit;
  resize: vertical;
  field-sizing: content;
}
@media (max-width: 540px) {
  .qe-choice { grid-template-columns: 36px 29px minmax(0, 1fr) 36px; }
  .qe-choice textarea { padding-inline: 9px; }
}
</style>
