import { computed, shallowRef } from 'vue';
import { showConfirmDialog, showToast } from 'vant';
import { api } from '../api/request';
import { useAuthStore } from '../stores/auth';
import type { LearningAdvice, StatsPayload } from '../types/stats';
import { answeredCountForDisplay, completionRateForDisplay, defaultStatsPayload, gradedTotal } from '../types/stats';
import { formatDuration } from '../utils/duration';
import { clearPendingAnswerQueue } from '../utils/pendingAnswerQueue';
import { requestPendingAnswerSessionFlush } from '../utils/pendingAnswerSync';
import { clearPracticeResumesForUser } from '../utils/practiceResume';

export function usePracticeStats() {
  const auth = useAuthStore();
  const loading = shallowRef(true);
  const clearing = shallowRef(false);
  const loadError = shallowRef('');
  const stats = shallowRef<StatsPayload>(defaultStatsPayload());
  let requestId = 0;
  const displayAnswerCount = computed(() => answeredCountForDisplay(stats.value));
  const gradedQuestionCount = computed(() => gradedTotal(stats.value));
  const completionRate = computed(() => completionRateForDisplay(stats.value));
  const pendingAnswerUserKey = computed(() => auth.user?.id || auth.user?.email || auth.user?.username || '');

  const unansweredCount = computed(() => Math.max(gradedQuestionCount.value - displayAnswerCount.value, 0));
  const durationParts = computed(() => {
    const text = formatDuration(stats.value.totalDurationSeconds);
    return Array.from(text.matchAll(/(\d+)(\D+)/g), ([, value, unit]) => ({ value, unit }));
  });

  const wrongDistribution = computed(() => {
    return [...(stats.value.subjectStats || [])]
      .filter((item) => Number(item.wrongQuestionCount || 0) > 0)
      .sort((a, b) => Number(b.wrongQuestionCount || 0) - Number(a.wrongQuestionCount || 0))
      .slice(0, 6);
  });

  const subjectMasteryList = computed(() => {
    return [...(stats.value.subjectStats || [])]
      .sort((a, b) => {
        const aw = Number(a.wrongQuestionCount || 0);
        const bw = Number(b.wrongQuestionCount || 0);
        if (bw !== aw) return bw - aw;
        return Number(b.answerCount || 0) - Number(a.answerCount || 0);
      });
  });

  const learningAdvice = computed<LearningAdvice[]>(() => {
    const advice: LearningAdvice[] = [];
    const topWrong = wrongDistribution.value[0];

    if (topWrong) {
      advice.push({
        type: 'danger',
        icon: 'warning',
        title: `先复习《${topWrong.name}》`,
        desc: `还有 ${topWrong.wrongQuestionCount} 道错题，重做时试着说出每个选项的理由。`
      });
    }

    if (Number(stats.value.answerCount || 0) > 0 && Number(stats.value.accuracy || 0) < 60) {
      advice.push({
        type: 'warn',
        icon: 'percent',
        title: '每做完一题，先看解析',
        desc: '试着找出遗漏的条件，再进入下一题。'
      });
    }

    if (unansweredCount.value && !stats.value.answerCount && !displayAnswerCount.value) {
      advice.push({
        type: 'blue',
        icon: 'practice',
        title: '从一个熟悉的单元开始',
        desc: '在题库里选一门课，先做几道题。每次作答后，都可以在这里查看练习进度。'
      });
    } else if (unansweredCount.value > 0) {
      advice.push({
        type: 'blue',
        icon: 'practice',
        title: `还有 ${unansweredCount.value} 道题未做`,
        desc: '从正在学习的单元继续顺序练习。'
      });
    }

    if (!advice.length && !gradedQuestionCount.value && stats.value.totalQuestionCount) {
      advice.push({
        type: 'blue',
        icon: 'practice',
        title: '打开题库自主复习',
        desc: '简答题和文档可随时查看，不计入完成度和正确率。'
      });
    } else if (!advice.length) {
      const finished = gradedQuestionCount.value < stats.value.totalQuestionCount ? '可判分题目已练完' : '全部题目已练完';
      advice.push({
        type: 'ok',
        icon: 'sparkle',
        title: gradedQuestionCount.value ? finished : '暂无可练习的题目',
        desc: stats.value.totalQuestionCount ? '用随机练习打乱题目顺序，看看哪些知识点还需要巩固。' : '题库更新后，可以在这里查看每门课的进度。'
      });
    }

    return advice.slice(0, 3);
  });

  async function loadStats(options: { silent?: boolean } = {}) {
    const id = ++requestId;
    if (!options.silent) loading.value = true;
    try {
      await requestLocalPendingAnswerFlush();
      const response = await api.get<StatsPayload>('/practice/stats');
      if (id !== requestId) return;
      stats.value = { ...defaultStatsPayload(), ...response };
      loadError.value = '';
    } catch (error) {
      if (id !== requestId) return;
      const message = error instanceof Error ? error.message : '统计加载失败，请稍后重试';
      if (options.silent) showToast({ type: 'fail', message });
      else loadError.value = message;
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  function requestLocalPendingAnswerFlush() {
    const userKey = pendingAnswerUserKey.value;
    if (!userKey) return Promise.resolve(0);
    return requestPendingAnswerSessionFlush(userKey, { dispatchStatsUpdated: true });
  }

  async function clearRecords() {
    const userKey = pendingAnswerUserKey.value;
    if (!userKey) return;
    try {
      await showConfirmDialog({
        title: '清空记录',
        message: '将删除当前账号的答题记录、错题、收藏、练习和背题进度，包括简答题作答内容和本机草稿。清空后无法恢复。',
        confirmButtonColor: '#bd3b3b',
        confirmButtonText: '确认清空',
        cancelButtonText: '取消'
      });
    } catch {
      return;
    }

    if (pendingAnswerUserKey.value !== userKey) return;
    clearing.value = true;
    try {
      await api.delete('/practice/records');
      clearPendingAnswerQueue(userKey);
      const localCleared = clearPracticeResumesForUser(userKey);
      if (localCleared) showToast({ type: 'success', message: '记录已清空' });
      else showToast({ type: 'fail', message: '云端记录已清空，本机进度和草稿可能仍有保留。' });
      window.dispatchEvent(new Event('qanda:stats-updated'));
      await loadStats();
    } catch (error) {
      showToast({ type: 'fail', message: error instanceof Error ? error.message : '清空失败' });
    } finally {
      clearing.value = false;
    }
  }

  return {
    stats,
    loading,
    loadError,
    clearing,
    displayAnswerCount,
    gradedQuestionCount,
    completionRate,
    durationParts,
    wrongDistribution,
    subjectMasteryList,
    learningAdvice,
    loadStats,
    clearRecords
  };
}
