<script setup lang="ts">
import { ChevronRight } from '@lucide/vue';
import SubjectCover from '../SubjectCover.vue';
import { completionRateForDisplay, gradedTotal, type SubjectStat } from '../../types/stats';

defineProps<{ subjects: SubjectStat[]; bankCount: number }>();
</script>

<template>
  <section class="report-subjects">
    <div class="report-heading">
      <h2>科目进度</h2>
      <span>{{ subjects.length }} 个科目，{{ bankCount }} 个单元</span>
    </div>
    <div v-if="!subjects.length" class="report-status">暂无科目</div>
    <template v-else>
      <div class="report-row report-column-labels" aria-hidden="true">
        <span>科目</span>
        <span>已做 / 可判分题</span>
        <span>正确率</span>
        <span>错题</span>
        <span>收藏</span>
      </div>
      <ul class="report-subject-list">
        <li v-for="subject in subjects" :key="subject.id" class="report-row">
          <RouterLink class="report-subject" :to="{ name: 'library', query: { subjectId: subject.id } }">
            <SubjectCover :id="subject.id" :name="subject.name" :color="subject.color" class="report-cover" />
            <span>{{ subject.name }}</span>
            <ChevronRight :size="17" aria-hidden="true" />
          </RouterLink>
          <div v-if="gradedTotal(subject)" class="report-count">
            <span class="report-meter" aria-hidden="true">
              <span :style="{ width: `${completionRateForDisplay(subject)}%` }"></span>
            </span>
            <span><span class="report-mobile-label">已做 </span>{{ subject.answerCount }} / {{ gradedTotal(subject) }}</span>
          </div>
          <span v-else class="report-count">{{ subject.totalQuestionCount ? '不计进度' : '暂无题目' }}</span>
          <span><span class="report-mobile-label">正确率 </span>{{ subject.answerCount ? `${subject.accuracy}%` : '—' }}</span>
          <RouterLink :to="{ name: 'wrongs', query: { subjectId: subject.id } }" :aria-label="`${subject.name}错题 ${subject.wrongQuestionCount} 道`">
            <span class="report-mobile-label">错题 </span>{{ subject.wrongQuestionCount }}
          </RouterLink>
          <RouterLink :to="{ name: 'favorites', query: { subjectId: subject.id } }" :aria-label="`${subject.name}收藏 ${subject.favoriteCount} 道`">
            <span class="report-mobile-label">收藏 </span>{{ subject.favoriteCount }}
          </RouterLink>
        </li>
      </ul>
    </template>
  </section>
</template>
