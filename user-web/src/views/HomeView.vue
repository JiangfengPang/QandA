<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { ArrowRight, ChevronRight, Megaphone, Moon, Sun } from '@lucide/vue';
import PinnedAnnouncement from '../components/PinnedAnnouncement.vue';
import StudyOverview from '../components/StudyOverview.vue';
import SubjectCover from '../components/SubjectCover.vue';
import { usePageResume } from '../composables/usePageResume';
import { usePracticeStats } from '../composables/usePracticeStats';
import { completionRateForDisplay, gradedTotal } from '../types/stats';
import { useAuthStore } from '../stores/auth';
import { useAnnouncementsStore } from '../stores/announcements';

const auth = useAuthStore();
const notices = useAnnouncementsStore();
const { stats, loadStats, loading, loadError } = usePracticeStats();
const latest = computed(() => notices.items[0]);
const recent = computed(() => stats.value.recentBank?.questionCount ? stats.value.recentBank : null);
const availableSubjects = computed(() => stats.value.subjectStats.filter(subject => subject.totalQuestionCount > 0));
const practiceLink = computed(() => {
  if (recent.value) return { name: 'practice', params: { bankId: recent.value.id } };
  return { name: 'library', query: { subjectId: availableSubjects.value[0]?.id } };
});
const now = shallowRef(new Date());
const dateLabel = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' });
const isDaytime = computed(() => now.value.getHours() >= 5 && now.value.getHours() < 18);
const greeting = computed(() => {
  const hour = now.value.getHours();
  if (hour >= 18 || hour < 5) return '晚上好';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  return '下午好';
});
let clock: number | undefined;

function refresh() {
  if (loading.value || document.hidden) return;
  void loadStats({ silent: !loadError.value });
}

usePageResume(() => {
  now.value = new Date();
  refresh();
});

onMounted(() => {
  clock = window.setInterval(() => { now.value = new Date(); }, 60_000);
  void notices.load();
  void loadStats();
  window.addEventListener('qanda:stats-updated', refresh);
});

onBeforeUnmount(() => {
  window.clearInterval(clock);
  window.removeEventListener('qanda:stats-updated', refresh);
});
</script>

<template>
  <div class="study-page home-page">
    <section class="welcome">
      <div class="welcome-copy">
        <p class="date">
          <component :is="isDaytime ? Sun : Moon" :size="18" aria-hidden="true" />
          {{ dateLabel.format(now) }} {{ weekday.format(now) }}
        </p>
        <h1>{{ greeting }}，{{ auth.user?.nickname || '同学' }}</h1>
        <template v-if="!loading && !loadError">
          <p v-if="recent" class="last-bank">上次练习　{{ [recent.subjectName, recent.name].filter(Boolean).join(' · ') }}</p>
          <p v-else-if="stats.totalQuestionCount">从 {{ availableSubjects.length }} 个科目、{{ stats.totalQuestionCount.toLocaleString() }} 道题中选择今天的练习。</p>
          <p v-else>题库更新后就可以开始练习了。</p>
          <RouterLink
            v-if="recent || stats.totalQuestionCount"
            class="study-button study-button--primary"
            :to="practiceLink"
          >
            {{ recent ? '进入该单元' : '开始练习' }}
            <ArrowRight :size="18" aria-hidden="true" />
          </RouterLink>
        </template>
      </div>
      <img class="campus" src="/assets/study/campus.webp" width="2098" height="749" fetchpriority="high" alt="" />
    </section>
    <RouterLink v-if="latest" class="bulletin" :to="{ name: 'announcements', query: { id: latest.id } }">
      <Megaphone :size="18" aria-hidden="true" />
      <strong>{{ latest.pinned || latest.isPinned ? '置顶公告' : '公告' }}</strong>
      <span>{{ latest.title }}</span>
      <ChevronRight :size="16" aria-hidden="true" />
    </RouterLink>

    <div v-if="loading" class="home-status" role="status">
      <van-loading type="spinner" size="22">正在加载学习进度…</van-loading>
    </div>
    <div v-else-if="loadError" class="home-status" role="alert">
      <p>暂时无法加载学习进度。</p>
      <button class="study-button" type="button" @click="loadStats()">重新加载</button>
      <RouterLink to="/library" class="study-button study-button--primary">进入题库</RouterLink>
    </div>
    <div v-else class="home-content">
      <section aria-labelledby="subjects-title">
        <div class="home-title">
          <h2 id="subjects-title">我的科目</h2>
          <RouterLink to="/library">全部题库<ChevronRight :size="16" aria-hidden="true" /></RouterLink>
        </div>
        <ul v-if="stats.subjectStats.length" class="bookshelf">
          <li v-for="subject in stats.subjectStats" :key="subject.id">
            <RouterLink :to="{ name: 'library', query: { subjectId: subject.id } }">
              <SubjectCover :id="subject.id" :name="subject.name" :color="subject.color" />
              <div class="book-title">
                <strong>{{ subject.name }}</strong>
                <p>
                  <span v-if="subject.bankCount != null">{{ subject.bankCount }} 个单元</span>
                  <span>{{ subject.totalQuestionCount ? subject.totalQuestionCount.toLocaleString() + ' 题' : '暂无题目' }}</span>
                </p>
              </div>
              <div v-if="gradedTotal(subject)" class="book-progress">
                <span class="track" aria-hidden="true">
                  <span :style="{ width: completionRateForDisplay(subject) + '%' }"></span>
                </span>
                <span v-if="gradedTotal(subject) < subject.totalQuestionCount">已做 {{ subject.answerCount }} / {{ gradedTotal(subject) }} 题</span>
                <span v-else>{{ subject.answerCount ? '已做 ' + subject.answerCount.toLocaleString() + ' 题' : '未开始' }}</span>
              </div>
              <span v-else-if="subject.totalQuestionCount" class="book-progress">自主复习</span>
              <ChevronRight :size="18" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
        <p v-else class="home-status">暂无科目</p>
      </section>
      <StudyOverview :stats="stats" />
    </div>
    <PinnedAnnouncement />
  </div>
</template>

<style scoped>
.welcome {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  align-items: center;
  gap: 24px;
  padding-bottom: 32px;
}

.welcome-copy {
  min-width: 0;
  color: var(--muted);
  font-size: 16px;
  overflow-wrap: anywhere;
}

.welcome .date {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 14px;
  font-weight: 500;
  word-spacing: .35em;
}

.date svg { color: #ed9b13; stroke-width: 2.2; }
.welcome h1 {
  color: var(--ink);
  font-size: clamp(30px, 2.9vw, 40px);
  margin: 14px 0 9px;
  font-weight: 700;
  letter-spacing: -.035em;
  text-wrap: pretty;
}
.welcome .study-button {
  margin-top: 26px;
  min-height: 46px;
  padding-inline: 23px;
  font-size: 15px;
  gap: 17px;
}
.welcome .study-button svg { transition: transform .18s; }
.welcome .study-button:hover svg { transform: translateX(3px); }
.campus { width: 100%; height: auto; display: block; }

.bulletin {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 14px;
  background-color: var(--wash);
  color: var(--accent);
  padding: 14px 20px;
  margin: -8px 0 26px;
  border-radius: 9px;
}
.bulletin strong { flex: none; font-weight: 550; }
.bulletin span {
  flex: 1;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bulletin:hover span { color: var(--accent); }
.home-content {
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) minmax(300px, 1fr);
  gap: clamp(32px, 7vw, 104px);
  align-items: start;
  padding-top: 34px;
  border-top: 1px solid var(--line);
}
.bulletin + .home-content { padding-top: 8px; border: 0; }

.home-page :deep(.home-title),
.home-page :deep(.home-title a) {
  display: flex;
  align-items: center;
}

.home-page :deep(.home-title) {
  justify-content: space-between;
  margin-bottom: 9px;
  gap: 15px;
}
.home-page :deep(.home-title h2) { font-size: 22px; font-weight: 650; }
.home-page :deep(.home-title a) {
  font-size: 14px;
  min-height: 40px;
  color: var(--muted);
  gap: 3px;
}
.home-page :deep(.home-title a:hover) { color: var(--accent); }

.home-status {
  text-align: center;
  color: var(--muted);
  padding: 48px 0;
}
.home-status .study-button { margin: 18px 6px; }

.bookshelf {
  list-style: none;
  padding: 0;
}
.bookshelf li + li { border-top: 1px solid var(--line); }
.bookshelf a {
  display: flex;
  align-items: center;
  min-height: 82px;
  padding: 12px 0;
  gap: 18px;
  font-size: 16px;
}
.book-title {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.book-title strong { font-weight: 600; font-size: 17px; }
.book-title p, .book-progress {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.book-title p { margin-top: 5px; }
.book-title p span + span::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  margin: 0 9px 3px;
  background: #99a6ba;
}
.book-progress {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
}
.book-progress > span:last-child { min-width: 4em; text-align: right; }
.track {
  display: block;
  height: 5px;
  width: clamp(52px, 8vw, 120px);
  background: #edf0f5;
  border-radius: 5px;
  overflow: hidden;
}
.track span { display: block; height: 100%; background: var(--accent); border-radius: inherit; }
.bookshelf a > svg { color: #91a0b7; }
.bookshelf a:hover, .bookshelf a:hover > svg { color: var(--accent); }
.bookshelf a:hover .subject-cover { transform: translateY(-2px); }
.subject-cover { transition: transform .18s; }

@media (max-width: 1000px) {
  .welcome-copy { font-size: 15px; }
  .bookshelf a { gap: 12px; }
  .track { display: none; }
  .home-content { gap: 5vw; }
}
@media (max-width: 800px) {
  .home-content { grid-template-columns: 1fr; gap: 30px; padding-top: 22px; }
  .overview { padding-top: 20px; border-top: 1px solid var(--line); }
  .welcome h1 { font-size: 27px; }
  .welcome { grid-template-columns: 1fr 1.2fr; margin-top: 0; gap: 12px; padding-bottom: 26px; }
  .welcome .study-button { margin-top: 20px; min-height: 44px; }
}

@media (max-width: 600px) {
  .welcome { display: flex; flex-direction: column-reverse; gap: 20px; align-items: stretch; }
  .welcome-copy { font-size: 14px; }
  .welcome h1 { font-size: 26px; margin: 8px 0; }
  .welcome .date { font-size: 13px; gap: 6px; }
  .welcome .study-button { width: 100%; margin-top: 18px; }
  .campus { max-height: 154px; object-fit: contain; }
  .home-page :deep(.home-title) { margin-bottom: 4px; }
  .home-page :deep(.home-title h2) { font-size: 20px; }
  .bookshelf a { min-height: 78px; }
  .subject-cover { width: 37px; }
  .book-title strong { font-size: 16px; }
  .book-title p { margin-top: 3px; font-size: 12px; }
  .book-progress { font-size: 12px; }
  .bookshelf a > svg { width: 15px; margin-left: -6px; }
}
</style>
