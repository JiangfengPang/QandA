<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ArrowRight, Bell, CheckCheck, ChevronRight, Pin } from '@lucide/vue';
import { showToast } from 'vant';
import AnnouncementArticle from '../components/AnnouncementArticle.vue';
import { useAnnouncementsStore } from '../stores/announcements';

const route = useRoute();
const router = useRouter();
const announcements = useAnnouncementsStore();
const compactScreen = window.matchMedia('(max-width: 760px)');
const compact = shallowRef(compactScreen.matches);
const markingAll = shallowRef(false);
const readError = shallowRef(false);
const list = useTemplateRef<HTMLElement>('list');
const backLink = useTemplateRef<HTMLButtonElement>('backLink');
const selected = computed(() => {
  if (route.query.id) return announcements.items.find(item => item.id === route.query.id);
  if (!compact.value) return announcements.items[0];
});

function syncLayout() {
  compact.value = compactScreen.matches;
}

onMounted(() => {
  compactScreen.addEventListener('change', syncLayout);
  void announcements.load();
});
onBeforeUnmount(() => compactScreen.removeEventListener('change', syncLayout));

async function markRead(id?: string) {
  readError.value = false;
  if (!id) return;
  try {
    await announcements.markRead(id);
  } catch {
    if (selected.value?.id === id) readError.value = true;
  }
}

watch(() => selected.value?.id, markRead, { immediate: true });

watch(() => route.query.id, (id, previous) => {
  if (route.name !== 'announcements') return;
  if (!compact.value) {
    window.scrollTo({ top: 0 });
  } else if (id) {
    backLink.value?.focus();
  } else {
    list.value?.querySelector<HTMLAnchorElement>(`[data-id="${CSS.escape(String(previous))}"]`)?.focus();
  }
}, { flush: 'post' });

function returnToList() {
  if (window.history.state?.back === '/announcements') router.back();
  else void router.replace({ name: 'announcements' });
}

async function readAll() {
  if (markingAll.value) return;
  markingAll.value = true;
  try {
    await announcements.markAllRead();
    showToast('已全部标为已读');
  } catch {
    showToast('未能全部标为已读，请重试');
  } finally {
    markingAll.value = false;
  }
}
</script>

<template>
  <section class="study-page notices" :class="{ 'notices--reading': selected }">
    <header v-if="compact && selected" class="notices__back">
      <button ref="backLink" type="button" class="notices__link" @click="returnToList">
        <ArrowLeft :size="18" aria-hidden="true" /> 返回公告列表
      </button>
    </header>
    <header v-else class="study-heading">
      <h1>公告</h1>
      <button
        v-if="announcements.unreadCount || markingAll"
        type="button"
        class="notices__link"
        :disabled="markingAll || announcements.loading"
        @click="readAll"
      >
        <CheckCheck :size="18" aria-hidden="true" />
        {{ markingAll ? '标记中…' : '全部标为已读' }}
      </button>
    </header>

    <div v-if="announcements.error" class="notices__failure" role="alert">
      {{ announcements.items.length ? '公告更新失败，正在显示上次的内容。' : '公告加载失败，请检查网络连接。' }}
      <button type="button" class="notices__link" @click="announcements.load()">重新加载</button>
    </div>
    <div v-else-if="route.query.id && !selected && !announcements.loading" class="notices__failure" role="status">
      这条公告已下线。
      <RouterLink class="notices__link" :to="{ name: 'announcements' }" replace>查看全部公告</RouterLink>
    </div>
    <div v-else-if="readError && selected && !selected.read" class="notices__failure" role="alert">
      未能标记这条公告为已读。
      <button type="button" class="notices__link" @click="markRead(selected.id)">重试</button>
    </div>
    <div v-if="announcements.items.length" class="notices__layout">
      <nav ref="list" class="notices__list" aria-label="公告列表">
        <RouterLink
          v-for="item in announcements.items"
          :key="item.id"
          :data-id="item.id"
          class="notices__entry"
          :aria-current="item.id === selected?.id ? 'true' : 'false'"
          :to="{ name: 'announcements', query: { id: item.id } }"
        >
          <span class="notices__meta">
            <span v-if="item.pinned || item.isPinned" class="notices__pin">
              <Pin :size="13" aria-hidden="true" />置顶
            </span>
            <span>{{ item.category }}</span>
            <time :datetime="item.publishedAt.replace(' ', 'T')">{{ item.publishedAt.slice(0, 10) }}</time>
          </span>
          <strong>
            <span v-if="!item.read" class="notices__unread" role="img" aria-label="未读"></span>
            {{ item.title }}
          </strong>
          <span class="notices__summary">{{ item.summary }}</span>
          <ChevronRight v-if="compact" class="notices__arrow" :size="17" aria-hidden="true" />
        </RouterLink>
      </nav>
      <AnnouncementArticle v-if="selected" :key="selected.id" class="notices__article" :item="selected" :page-title="compact" />
    </div>
    <div v-else-if="announcements.loading" class="notices__empty" role="status">
      <van-loading type="spinner" size="22">正在加载公告…</van-loading>
    </div>
    <div v-else-if="!announcements.error" class="notices__empty">
      <div class="notices__symbol" aria-hidden="true"><Bell :size="36" :stroke-width="1.6" /></div>
      <h2>暂无公告</h2>
      <p>题库更新和系统通知会显示在这里。</p>
      <RouterLink class="notices__link" to="/library">去题库练习 <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
    </div>
  </section>
</template>

<style scoped>
.notices__layout {
  display: grid;
  grid-template-columns: minmax(260px, 32%) minmax(0, 1fr);
  align-items: start;
  gap: clamp(32px, 5vw, 72px);
}

.notices__list {
  position: sticky;
  top: calc(var(--study-header-height) + 28px);
  max-height: calc(100dvh - var(--study-header-height) - 64px);
  overflow: auto;
  border-right: 1px solid var(--line);
  padding-right: clamp(16px, 2vw, 30px);
  scrollbar-width: thin;
}

.notices__entry {
  display: grid;
  position: relative;
  gap: 7px;
  padding: 20px 16px;
  border-bottom: 1px solid var(--line);
  color: var(--ink);
  overflow-wrap: anywhere;
  content-visibility: auto;
  contain-intrinsic-size: auto 110px;
}

.notices__entry[aria-current="true"] {
  background: var(--wash);
  box-shadow: inset 3px 0 var(--accent);
}

.notices__entry:hover strong,
.notices__entry[aria-current="true"] strong {
  color: var(--accent);
}

.notices__entry:focus-visible {
  outline-offset: -3px;
}

.notices__meta {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
  align-items: center;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.45;
}

.notices__meta time {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.notices__pin {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;
  color: var(--accent);
}

.notices__entry strong {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.55;
}

.notices__summary {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.65;
  color: var(--muted);
}

.notices__unread {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-right: 4px;
  background: var(--accent);
  vertical-align: .15em;
}

.notices__article {
  max-width: 680px;
  padding-block: 12px 36px;
}

.notices__link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--accent);
}

.notices__link:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.notices__empty {
  display: grid;
  justify-items: center;
  align-content: center;
  min-height: 42vh;
  color: var(--muted);
  text-align: center;
  font-size: 15px;
}

.notices__symbol {
  display: grid;
  place-items: center;
  width: 82px;
  height: 82px;
  border-radius: 50%;
  background: #edf4ff;
  color: var(--accent);
}

.notices__empty h2 {
  margin: 18px 0 8px;
  font-size: 19px;
  font-weight: 600;
  color: var(--ink);
}

.notices__empty .notices__link {
  margin-top: 6px;
  font-size: 15px;
}

.notices__failure {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  color: var(--muted);
  font-size: 14px;
}

@media (max-width: 760px) {
  .notices__layout {
    display: block;
  }

  .notices__list {
    position: static;
    border: 0;
    padding: 0;
    max-height: none;
    overflow: visible;
  }

  .notices--reading .notices__list {
    display: none;
  }

  .notices__entry {
    padding: 18px 22px 18px 0;
  }

  .notices__arrow {
    position: absolute;
    top: 50%;
    right: 0;
    color: var(--muted);
  }
}
</style>
