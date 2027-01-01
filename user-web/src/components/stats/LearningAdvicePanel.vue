<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
import type { LearningAdvice, SubjectStat } from '../../types/stats';

defineProps<{ items: LearningAdvice[]; distribution: SubjectStat[]; practiceSubjectId?: string }>();
</script>

<template>
  <aside class="report-advice">
    <h2>学习建议</h2>
    <div v-for="item in items" :key="item.title" class="report-advice-item">
      <strong>{{ item.title }}</strong>
      <p>{{ item.desc }}</p>
    </div>
    <template v-if="distribution.length">
      <h3>错题分布</h3>
      <RouterLink
        v-for="subject in distribution"
        :key="subject.id"
        class="report-mistakes"
        :to="{ name: 'wrongs', query: { subjectId: subject.id } }"
      >
        <span>{{ subject.name }}</span>
        <span class="report-meter" aria-hidden="true">
          <span :style="{ width: `${subject.wrongQuestionCount / distribution[0].wrongQuestionCount * 100}%` }"></span>
        </span>
        <span>{{ subject.wrongQuestionCount }} 题</span>
      </RouterLink>
    </template>
    <RouterLink
      v-if="distribution.length || practiceSubjectId"
      class="report-link"
      :to="distribution.length
        ? { name: 'wrongs', query: { subjectId: distribution[0].id } }
        : { name: 'library', query: { subjectId: practiceSubjectId } }"
    >
      {{ distribution.length ? '复习错题' : '去题库练习' }}
      <ArrowUpRight :size="17" aria-hidden="true" />
    </RouterLink>
  </aside>
</template>
