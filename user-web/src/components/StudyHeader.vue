<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { Bell, BookOpen, ChartNoAxesColumn, House, NotebookPen, UserRound } from '@lucide/vue';
import { useAuthStore } from '../stores/auth';
import { useAnnouncementsStore } from '../stores/announcements';
import StudyBrand from './StudyBrand.vue';

defineProps<{ wrongCount: number }>();

const tabs = [
  { name: 'home', label: '首页', icon: House },
  { name: 'library', label: '题库', icon: BookOpen },
  { name: 'wrongs', label: '复盘', icon: NotebookPen },
  { name: 'stats', label: '统计', icon: ChartNoAxesColumn },
  { name: 'me', label: '我的', icon: UserRound }
];
const route = useRoute();
const auth = useAuthStore();
const notices = useAnnouncementsStore();
const avatarFailed = shallowRef(false);
const nickname = computed(() => auth.user?.nickname || '我的');
const initial = computed(() => Array.from(nickname.value)[0]?.toUpperCase());
const activeName = computed(() => {
  if (route.name === 'favorites') return 'wrongs';
  if (route.name === 'banks') return 'library';
  return route.name;
});

watch(() => auth.user?.avatarUrl, () => { avatarFailed.value = false; });
</script>

<template>
  <header class="study-header">
    <div class="study-width header-inner">
      <RouterLink to="/" class="home-link" aria-label="QandA 首页"><StudyBrand /></RouterLink>
      <nav class="primary-links" aria-label="主导航">
        <RouterLink
          v-for="tab in tabs"
          :key="tab.name"
          :to="{ name: tab.name }"
          :class="{ 'is-current': activeName === tab.name, 'mobile-only': tab.name === 'me' }"
          :aria-current="activeName === tab.name ? 'page' : undefined"
        >
          <component :is="tab.icon" :size="19" aria-hidden="true" />
          {{ tab.label }}
          <span v-if="tab.name === 'wrongs' && wrongCount" class="review-count" :aria-label="wrongCount + ' 道错题'">
            {{ wrongCount > 99 ? '99+' : wrongCount }}
          </span>
        </RouterLink>
      </nav>
      <div class="header-tools">
        <RouterLink
          to="/announcements"
          class="notice-link"
          :aria-label="notices.unreadCount ? '公告，' + notices.unreadCount + ' 条未读' : '公告'"
          title="公告"
        >
          <Bell :size="21" aria-hidden="true" />
          <span v-if="notices.unreadCount" class="notice-dot"></span>
        </RouterLink>
        <RouterLink to="/me" class="profile-link" :aria-label="'我的，' + nickname">
          <span class="profile-photo" aria-hidden="true">
            <img
              v-if="auth.user?.avatarUrl && !avatarFailed"
              :src="auth.user.avatarUrl"
              alt=""
              width="36"
              height="36"
              @error="avatarFailed = true"
            />
            <template v-else>{{ initial }}</template>
          </span>
          <span class="profile-name">{{ nickname }}</span>
        </RouterLink>
      </div>
    </div>
  </header>
</template>

<style scoped>
.study-header {
  position: sticky;
  z-index: 50;
  top: 0;
  background: white;
  border-bottom: 1px solid var(--line);
  padding-top: env(safe-area-inset-top);
}

.header-inner {
  display: flex;
  align-items: center;
  height: calc(var(--study-header-height) - env(safe-area-inset-top) - 1px);
  gap: clamp(36px, 7vw, 96px);
}

.home-link,
.primary-links,
.primary-links a,
.header-tools,
.profile-link,
.notice-link {
  display: flex;
  align-items: center;
}

.home-link { min-height: 44px; }
.primary-links {
  align-self: stretch;
  align-items: stretch;
  /* Leave room for the 99+ badge without moving the next link. */
  gap: clamp(34px, 3vw, 45px);
}

.primary-links a {
  color: #546075;
  font-size: 16px;
  font-weight: 520;
  gap: 9px;
  padding: 0 4px;
  position: relative;
  transition: color .15s;
}

.primary-links .is-current,
.primary-links a:hover,
.header-tools a:hover,
.header-tools a[aria-current="page"] {
  color: var(--accent);
}

.primary-links .is-current { font-weight: 650; }
.primary-links .is-current::after {
  content: '';
  position: absolute;
  bottom: -1px;
  inset-inline: 3px;
  height: 3px;
  background: var(--accent);
  border-radius: 3px 3px 0 0;
}

.primary-links .mobile-only { display: none; }
.review-count {
  position: absolute;
  top: calc(50% - 22px);
  left: 100%;
  background: #fce8e7;
  color: #aa3530;
  padding: 2px 5px;
  line-height: 1.25;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 650;
}

.header-tools {
  margin-left: auto;
  gap: 20px;
  font-size: 14px;
  font-weight: 550;
}

.notice-link {
  position: relative;
  color: #546075;
  height: 44px;
  width: 44px;
  justify-content: center;
  border-radius: 50%;
}

.notice-link:hover { background-color: var(--wash); }
.notice-dot {
  position: absolute;
  right: 9px;
  top: 8px;
  width: 10px;
  height: 10px;
  border: 2px solid white;
  border-radius: 50%;
  background-color: #eb624e;
}

.profile-link { gap: 10px; min-height: 44px; }
.profile-link::before {
  content: '';
  height: 24px;
  width: 1px;
  margin-right: 14px;
  background-color: var(--line);
}
.profile-photo {
  display: grid;
  place-items: center;
  border-radius: 50%;
  width: 36px;
  height: 36px;
  color: var(--accent);
  background: #e7eeff;
  font-weight: 650;
  font-size: 16px;
  overflow: hidden;
}

.profile-photo img { width: 100%; height: 100%; object-fit: cover; }
.profile-name {
  max-width: 8em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 980px) {
  .header-inner { gap: 40px; }
  .header-tools { gap: 8px; }
  .profile-link::before, .profile-name { display: none; }
}

@media (max-width: 760px) {
  .primary-links {
    position: fixed;
    inset: auto 0 0;
    height: var(--study-nav-clearance);
    padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    background: #fff;
    border-top: 1px solid var(--line);
    justify-content: space-evenly;
    gap: 0;
  }
  .primary-links a,
  .primary-links .mobile-only {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    font-size: 12px;
  }
  .primary-links svg { width: 22px; height: 22px; }
  .primary-links .is-current::after { display: none; }
  .review-count {
    top: 4px;
    left: calc(50% + 6px);
    font-size: 10px;
  }
  .home-link .study-brand { font-size: 22px; }
  .profile-link { display: none; }
  .notice-link { margin-right: -9px; }
}
</style>
