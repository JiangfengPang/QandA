<script setup lang="ts">
import { nextTick } from 'vue';
import { Plus, X } from '@lucide/vue';

const blanks = defineModel<string[][]>({ required: true });

function update(i: number, group: string[]) {
  blanks.value = blanks.value.map((values, index) => i === index ? group : values);
}

function edit(i: number, j: number, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  update(i, blanks.value[i].map((answer, index) => j === index ? value : answer));
}

async function add(i: number) {
  const group = blanks.value[i];
  if (group) update(i, [...group, '']);
  else blanks.value = [...blanks.value, ['']];
  await nextTick();
  document.getElementById('qe-blank-' + i + '-' + (group?.length ?? 0))?.focus();
}
</script>

<template>
  <section aria-label="填空答案">
    <div class="qe-heading">
      <strong>填空答案</strong>
      <span class="qe-muted">同一空的任一答案都可判对</span>
    </div>
    <div class="blank" v-for="(group, i) in blanks" :key="i">
      <div class="qe-heading">
        <span>第 {{ i + 1 }} 空</span>
        <button v-if="blanks.length > 1" class="qe-link qe-remove" type="button"
          @click="blanks = blanks.filter((_, index) => i !== index)">删除此空</button>
      </div>
      <div v-for="(answer, j) in group" :key="j" class="blank-answer">
        <input class="qe-input" :value="answer" :id="'qe-blank-' + i + '-' + j" maxlength="100000"
          :aria-label="'第 ' + (i + 1) + ' 空，答案 ' + (j + 1)" :placeholder="j ? '其他可接受答案' : '输入正确答案'"
          @input="edit(i, j, $event)" />
        <button v-if="group.length > 1" type="button" class="qe-icon qe-remove" aria-label="删除这个答案"
          @click="update(i, group.filter((_, index) => index !== j))"><X :size="16" aria-hidden="true"/></button>
      </div>
      <button type="button" class="qe-link" :disabled="group.length >= 20" @click="add(i)">添加同义答案</button>
    </div>
    <button type="button" class="qe-button" :disabled="blanks.length >= 20" @click="add(blanks.length)">
      <Plus :size="16" aria-hidden="true" /> 添加一空
    </button>
  </section>
</template>

<style scoped>
.blank { border-top: 1px solid var(--qe-line); padding-block: 14px; }
.blank .qe-heading { min-height: 32px; margin-bottom: 2px; }
.blank-answer { display: flex; align-items: center; margin: 5px 0; gap: 5px; }
</style>
