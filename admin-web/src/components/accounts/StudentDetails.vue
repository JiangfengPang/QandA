<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { Check, ChevronDown, X } from '@lucide/vue';
import { ElDrawer } from 'element-plus/es/components/drawer/index';
import { ElButton } from 'element-plus/es/components/button/index';
import { api } from '../../api/request';
import { formatDateTime } from '../../utils/date';
import { formatDuration, type UserDetail } from './accounts';
import AccountIdentity from './AccountIdentity.vue';

const current = defineModel<string>({ required: true });
const retry = shallowRef(0);
const error = shallowRef('');
const detail = shallowRef<UserDetail>();
const stats = computed(() => {
  if (!detail.value) return [];
  const { stats } = detail.value;
  return [
    ['答题次数', stats.answerCount.toLocaleString('zh-CN')],
    ['正确率', stats.answerCount ? stats.accuracy + '%' : '—'],
    ['错题', stats.wrongCount.toLocaleString('zh-CN')],
    ['收藏', stats.favoriteCount.toLocaleString('zh-CN')],
    ['练习时长', formatDuration(stats.durationSeconds)]
  ];
});

watch([current, retry], async ([id], _, clean) => {
  if (!id) return;
  const controller = new AbortController();
  clean(() => controller.abort());
  error.value = '';
  detail.value = undefined;
  try {
    const data = await api.get<UserDetail>('/admin/users/' + encodeURIComponent(id), { signal: controller.signal });
    if (!controller.signal.aborted) detail.value = data;
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause instanceof Error ? cause.message : '加载用户详情失败';
  }
}, { immediate: true });
</script>

<template>
  <ElDrawer :model-value="!!current" title="用户详情" size="560px" append-to-body destroy-on-close
    @update:model-value="open => { if (!open) current = '' }">
    <div v-if="error" role="alert" class="load-error">
      <span>{{ error }}</span>
      <ElButton @click="retry++">重新加载</ElButton>
    </div>
    <div v-else-if="!detail" v-loading="true" class="load-error" aria-label="正在读取用户详情" />
    <div v-else class="student-profile">
      <div class="profile-heading">
        <AccountIdentity :account="detail.user" />
        <span class="account-status" :class="{ active: detail.user.isActive }">
          {{ detail.user.isActive ? '已启用' : '已停用' }}
        </span>
      </div>
      <dl class="dates">
        <div><dt>注册时间</dt><dd>{{ formatDateTime(detail.user.createdAt) }}</dd></div>
        <div><dt>最近活跃</dt><dd>{{ detail.user.lastActiveAt ? formatDateTime(detail.user.lastActiveAt) : '从未活跃' }}</dd></div>
      </dl>
      <dl class="progress">
        <div v-for="[name, value] in stats" :key="name">
          <dt>{{ name }}</dt><dd>{{ value }}</dd>
        </div>
      </dl>
      <div class="history-heading">
        <h3>最近答题记录</h3>
        <span v-if="detail.recentAnswers.length">最近 {{ detail.recentAnswers.length }} 次</span>
      </div>
      <div v-if="!detail.recentAnswers.length" class="no-records">这位用户还没有答题记录</div>
      <details v-for="record in detail.recentAnswers" :key="record.id" class="record">
        <summary>
          <span class="context">{{ record.subjectName }} / {{ record.bankName }}</span>
          <time :datetime="record.createdAt">{{ formatDateTime(record.createdAt).slice(0, 16) }}</time>
          <span class="stem">{{ record.questionStem }}</span>
          <span class="outcome" :class="{ correct: record.isCorrect }">
            <component :is="record.isCorrect ? Check : X" :size="14"/>{{ record.isCorrect ? '正确' : '错误' }}
          </span>
          <ChevronDown :size="15" class="expand" aria-hidden="true"/>
        </summary>
        <div class="elapsed">用时 {{ formatDuration(record.durationSeconds) }}</div>
      </details>
    </div>
  </ElDrawer>
</template>

<style scoped>
.load-error, .no-records {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 160px;
  color: var(--muted);
  font-size: 14px;
}
.student-profile { color: var(--ink); font-variant-numeric: tabular-nums; }
.profile-heading, .history-heading, .dates, .progress {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.profile-heading :deep(.identity) { min-width: 0; }
.profile-heading :deep(.initial) { width: 48px; height: 48px; font-size: 20px; }
.profile-heading :deep(.person) { font-size: 18px; }
.profile-heading :deep(.secondary) { font-size: 14px; }
.dates { margin: 20px 0; }
.dates div { display: flex; gap: 10px; }
.dates dt, .progress dt, .history-heading span, .context, time, .elapsed {
  font-size: 12px;
  color: var(--muted);
}
.dates dd, .progress dd { margin: 0; }
.dates dd { font-size: 13px; }
.progress {
  margin: 0;
  border-block: 1px solid var(--line);
  padding: 19px 0;
}
.progress dd { margin-top: 5px; font-size: 18px; font-weight: 650; }
.progress div:last-child dd { font-size: 15px; line-height: 1.8; }
.history-heading { margin-top: 26px; }
.history-heading h3 { margin: 0; font-size: 16px; font-weight: 600; }
.record { border-bottom: 1px solid var(--line); }
.record summary {
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0,1fr) auto auto;
  align-items: start;
  gap: 7px 12px;
  padding: 14px 0;
  cursor: pointer;
}
.record summary::-webkit-details-marker { display: none; }
.record summary:hover .stem { color: var(--blue); }
.context, .stem { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
time { grid-column: 2 / 4; }
.stem { font-size: 14px; line-height: 1.5; }
.outcome { display: flex; gap: 3px; align-items: center; color: var(--danger); font-size: 13px; }
.correct { color: var(--green); }
.expand { color: var(--muted); align-self: start; margin-top: 3px; }
.record[open] .stem, .record[open] .context { white-space: pre-wrap; overflow-wrap: anywhere; }
.record[open] .expand { transform: rotate(180deg); }
.elapsed { margin: -6px 0 14px; }
</style>
