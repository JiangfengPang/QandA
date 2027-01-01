<script setup lang="ts">
import { groups } from './navigation';
import campus from '../../../../user-web/public/assets/study/campus.webp';
defineProps<{ compact: boolean }>();
</script>

<template>
  <aside class="admin-nav" :class="{ compact }">
    <RouterLink class="brand" to="/dashboard" aria-label="QandA 管理端首页">
      <img src="/study-book.svg" width="32" height="32" alt="" />
      <strong v-if="!compact">QandA</strong>
      <span v-if="!compact">管理端</span>
    </RouterLink>
    <nav aria-label="管理端导航">
      <section v-for="group in groups" :key="group.title" :aria-label="group.title">
        <h2 v-if="!compact">{{ group.title }}</h2>
        <RouterLink v-for="item in group.items" :key="item.path" class="entry" :to="item.path"
          :title="compact ? item.label : undefined" :aria-label="item.label">
          <component :is="item.icon" :size="compact ? 20 : 18" aria-hidden="true" />
          {{ compact ? item.short : item.label }}
        </RouterLink>
      </section>
    </nav>
    <div v-if="!compact" class="campus"><img :src="campus" alt="" /></div>
  </aside>
</template>

<style scoped>
.admin-nav {
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #f6f8fc;
  border-right: 1px solid var(--line);
}
a { color: inherit; text-decoration: none; }
.brand { display: flex; align-items: center; flex: 0 0 var(--bar); gap: 10px; padding: 0 23px; }
.brand strong { font-weight: 760; letter-spacing: -1.2px; font-size: 23px; }
.brand span { font-weight: 540; color: #526782; font-size: 12px; margin: 4px 0 0 0; }
nav { padding: 4px 15px 16px; overflow: auto; scrollbar-width: thin; }
section { display: grid; gap: 4px; }
section + section { margin-top: clamp(21px,3.3vh,38px); }
h2 { margin: 8px 0 6px 14px; font-size: 12px; font-weight: 510; color: #718099; }
.entry {
  display: flex;
  align-items: center;
  gap: 13px;
  border-radius: 9px;
  min-height: 42px;
  padding: 0 14px;
  font-weight: 510;
  color: #445773;
  transition: color .15s, background .15s;
}
.entry svg { color: #637895; }
.entry:hover { background: #eaf0f8; color: #1d3760; }
.entry.router-link-active { color: #1e52d6; font-weight: 630; background: #e2ebff; }
.entry:is(:hover,.router-link-active) svg { color: inherit; }
.campus { margin-top: auto; height: clamp(98px, 15vh, 160px); flex: none; overflow: hidden; mix-blend-mode: multiply; }
.campus img { width: 100%; height: 100%; object-fit: cover; object-position: 83% center; }
.compact .brand { justify-content: center; padding: 0; }
.compact nav { padding: 10px 8px; }
.compact section + section { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
.compact .entry { min-height: 55px; flex-direction: column; justify-content: center; padding: 0; font-size: 11px; gap: 3px; }
@media (max-height: 755px) { .campus { display: none; } }
@media (max-height: 670px) { .entry { min-height: 36px; } section + section { margin-top: 12px; } }
</style>
