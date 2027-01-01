<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import QxIcon from './QxIcon.vue';
import { useAuthStore } from '../stores/auth';

defineProps<{ reviewCount: number }>();
const route = useRoute();
const auth = useAuthStore();
const sidebarAvatarLoadFailed = ref(false);
const sidebarAvatarText = computed(() => (auth.user?.nickname || 'Q').slice(0, 1).toUpperCase());
const sidebarAvatarSrc = computed(() => {
  const value = auth.user?.avatarUrl || '';
  return value && !sidebarAvatarLoadFailed.value ? value : '';
});
const sidebarEmailText = computed(() => {
  const email = auth.user?.email || '';
  return email ? `邮箱：${maskEmail(email)}` : '邮箱未绑定';
});


watch(() => auth.user?.avatarUrl, () => {
  sidebarAvatarLoadFailed.value = false;
});

function isRouteActive(names: string[]) {
  return names.includes(String(route.name));
}

function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  if (!name || !domain) return email;
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}***@${domain}`;
}
</script>

<template>
  <aside class="app-sidebar">
    <RouterLink to="/me" class="brand">
      <span class="brand-mark is-user-avatar">
        <img v-if="sidebarAvatarSrc" :src="sidebarAvatarSrc" alt="用户头像" @error="sidebarAvatarLoadFailed = true" />
        <b v-else>{{ sidebarAvatarText }}</b>
      </span>
      <div>
        <strong>{{ auth.user?.nickname || '用户' }}</strong>
        <span>{{ sidebarEmailText }}</span>
      </div>
    </RouterLink>

    <nav class="nav-tabs" aria-label="主导航">
      <RouterLink to="/" class="nav-tab" :class="{ active: isRouteActive(['home']) }">
        <span class="nav-icon" aria-hidden="true">
          <QxIcon name="home" />
        </span>
        首页
      </RouterLink>

      <RouterLink to="/library" class="nav-tab" :class="{ active: isRouteActive(['library', 'banks', 'practice', 'memorize']) }">
        <span class="nav-icon" aria-hidden="true">
          <QxIcon name="library" />
        </span>
        题库
      </RouterLink>

      <RouterLink to="/wrongs" class="nav-tab" :class="{ active: isRouteActive(['wrongs', 'favorites']) }">
        <span class="nav-icon" aria-hidden="true">
          <QxIcon name="review" />
        </span>
        复盘
        <span v-if="reviewCount" class="nav-badge">{{ reviewCount }}</span>
      </RouterLink>

      <RouterLink to="/stats" class="nav-tab" :class="{ active: isRouteActive(['stats']) }">
        <span class="nav-icon" aria-hidden="true">
          <QxIcon name="stats" />
        </span>
        统计
      </RouterLink>

      <RouterLink to="/me" class="nav-tab" :class="{ active: isRouteActive(['me']) }">
        <span class="nav-icon" aria-hidden="true">
          <QxIcon name="user" />
        </span>
        我的
      </RouterLink>
    </nav>
  </aside>
</template>
