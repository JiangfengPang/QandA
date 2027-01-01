<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { showToast } from 'vant';
import AccessLayout from './components/AccessLayout.vue';
import PracticeSidebar from './components/PracticeSidebar.vue';
import StudyHeader from './components/StudyHeader.vue';
import { usePageResume } from './composables/usePageResume';
import { useAuthStore } from './stores/auth';
import { useAnnouncementsStore } from './stores/announcements';
import { requestPendingAnswerSessionFlush } from './utils/pendingAnswerSync';
import { startPresenceHeartbeat, stopPresenceHeartbeat } from './utils/presence';
import { clearReviewSummaryCache, fetchPracticeReviewSummary, type PracticeReviewSummary } from './utils/reviewSummary';

const route = useRoute();
const auth = useAuthStore();
const notices = useAnnouncementsStore();
const reviewSummary = ref<PracticeReviewSummary>({ wrongQuestionCount: 0, favoriteCount: 0 });
const isAuthLayout = computed(() => route.meta.layout === 'auth');
const isPracticeLayout = computed(() => route.meta.layout === 'practice');
let summaryRequestId = 0;

function pendingAnswerUserKey() {
  return auth.user?.id || auth.user?.email || auth.user?.username || '';
}

function requestAppPendingAnswerFlush() {
  if (isAuthLayout.value) return;
  const userKey = pendingAnswerUserKey();
  if (!userKey) return;
  void requestPendingAnswerSessionFlush(userKey, { dispatchStatsUpdated: true });
}

function handlePendingAnswerOnline() {
  requestAppPendingAnswerFlush();
}

async function refreshReviewSummary() {
  if (isAuthLayout.value) return;
  const userKey = pendingAnswerUserKey();
  if (!userKey) return;
  const id = ++summaryRequestId;
  try {
    const summary = await fetchPracticeReviewSummary(userKey);
    if (id === summaryRequestId && pendingAnswerUserKey() === userKey) reviewSummary.value = summary;
  } catch {
    // Preserve the previous badge if the network drops while the page is resuming.
  }
}

function invalidateReviewSummary() {
  const userKey = pendingAnswerUserKey();
  if (!userKey || isAuthLayout.value) return;
  clearReviewSummaryCache(userKey);
  void refreshReviewSummary();
}

usePageResume(() => {
  if (route.meta.layout !== 'main') return;
  invalidateReviewSummary();
  void notices.load();
});

watch(() => route.name, refreshReviewSummary);
watch(() => auth.user?.id, () => {
  notices.reset();
  reviewSummary.value = { wrongQuestionCount: 0, favoriteCount: 0 };
});

watch(
  () => route.meta.layout === 'main' && auth.user?.id,
  enabled => { if (enabled) void notices.load(); },
  { immediate: true }
);

watch(
  () => Boolean(auth.user) && !isAuthLayout.value,
  (enabled) => {
    if (enabled) {
      startPresenceHeartbeat(enabled => { if (auth.user) auth.user.aiTutorEnabled = enabled; });
      requestAppPendingAnswerFlush();
    } else {
      void stopPresenceHeartbeat({ notify: true });
    }
  },
  { immediate: true }
);
function handleAnswerStorageUnavailable() {
  showToast({ message: '本机存储不可用，答案仅暂存在当前页面。请保持页面打开并尽快提交。', duration: 6000 });
}

onMounted(() => {
  window.addEventListener('qanda:answer-storage-unavailable', handleAnswerStorageUnavailable);
  refreshReviewSummary();
  window.addEventListener('qanda:stats-updated', invalidateReviewSummary);
  window.addEventListener('online', handlePendingAnswerOnline);
});

onBeforeUnmount(() => {
  window.removeEventListener('qanda:answer-storage-unavailable', handleAnswerStorageUnavailable);
  window.removeEventListener('qanda:stats-updated', invalidateReviewSummary);
  window.removeEventListener('online', handlePendingAnswerOnline);
  void stopPresenceHeartbeat({ notify: true });
});
</script>

<template>
  <AccessLayout v-if="isAuthLayout" />
  <main v-else-if="route.name === 'practice'">
    <RouterView :key="route.fullPath" />
  </main>
  <div v-else-if="isPracticeLayout" class="app-frame is-layout-practice is-practice-frame">
    <PracticeSidebar :review-count="reviewSummary.wrongQuestionCount" />
    <main class="app-shell">
      <RouterView />
    </main>
  </div>
  <div v-else-if="route.name" class="study-shell">
    <a class="skip-content" href="#study-content">跳到主要内容</a>
    <StudyHeader :wrong-count="reviewSummary.wrongQuestionCount" />
    <main id="study-content" class="study-main study-width" tabindex="-1">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.skip-content {
  position: fixed;
  z-index: 80;
  top: 8px;
  left: 12px;
  padding: 10px 16px;
  background: white;
  color: var(--accent);
  transform: translateY(-150%);
}

.skip-content:focus { transform: none; }
.study-main:focus { outline: none; }
</style>
