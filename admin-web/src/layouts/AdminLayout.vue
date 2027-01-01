<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { PanelLeftClose, PanelLeftOpen } from '@lucide/vue';
import AdminNavigation from '../components/admin/AdminNavigation.vue';
import AccountMenu from '../components/admin/AccountMenu.vue';
import QuickJump from '../components/admin/QuickJump.vue';
import { dismissScrolledSelect } from '../components/admin/selectDefaults';

const route = useRoute();
const content = useTemplateRef('content');
const inDesk = computed(() => route.path === '/workspace');
const laptop = window.matchMedia('(max-width: 1180px)');
const narrow = shallowRef(laptop.matches);
const manual = shallowRef<boolean>();
const compact = computed(() => manual.value ?? (inDesk.value || narrow.value));
const toggleTitle = computed(() => compact.value ? '展开导航' : '收起导航');
const preferenceKey = computed(() => inDesk.value ? 'qanda-desk-nav' : 'qanda-admin-nav');

function restore() {
  narrow.value = laptop.matches;
  manual.value = undefined;
  if (narrow.value) return;
  try {
    const value = localStorage.getItem(preferenceKey.value);
    if (value) manual.value = value === 'compact';
  } catch { /* Use the layout default without local storage. */ }
}
function toggle() {
  manual.value = !compact.value;
  if (!narrow.value) {
    try { localStorage.setItem(preferenceKey.value, manual.value ? 'compact' : 'full'); } catch { /* session only */ }
  }
}
laptop.addEventListener('change', restore);
onBeforeUnmount(() => laptop.removeEventListener('change', restore));
watch(inDesk, restore, { immediate: true });
watch(() => route.path, () => {
  if (narrow.value) manual.value = undefined;
  content.value?.scrollTo(0, 0);
});
</script>

<template>
  <div class="admin-layout" :class="{ small: compact, overlay: narrow && !compact }">
    <button v-if="narrow && !compact" class="nav-shade" aria-label="关闭导航" @click="toggle"></button>
    <AdminNavigation :compact="compact" />
    <header class="admin-bar">
      <button type="button" class="admin-icon toggle-nav" :aria-label="toggleTitle" :title="toggleTitle"
        :aria-expanded="!compact" @click="toggle">
        <component :is="compact ? PanelLeftOpen : PanelLeftClose" :size="19" />
      </button>
      <div v-show="inDesk" id="workspace-tools"></div>
      <QuickJump v-if="!inDesk" />
      <AccountMenu />
    </header>
    <main ref="content" class="admin-content" :class="{ workspace: inDesk }" @scroll="dismissScrolledSelect">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.admin-layout {
  --bar: 64px;
  --pad: clamp(24px, 2.55vw, 40px);
  --nav: 216px;
  height: 100dvh;
  display: grid;
  grid-template: 'sidebar header' var(--bar) 'sidebar main' minmax(0,1fr) / var(--nav) minmax(0,1fr);
}
.admin-layout.small, .admin-layout.overlay { --nav: 72px; }
.admin-nav { grid-area: sidebar; }
.overlay .admin-nav { position: fixed; z-index: 100; inset: 0 auto 0 0; width: 216px; }
.nav-shade { position: fixed; z-index: 90; inset: 0; background: #192d5329; border: 0; }
.admin-bar {
  grid-area: header;
  display: flex;
  align-items: center;
  gap: 19px;
  border-bottom: 1px solid var(--line);
  padding: 0 var(--pad) 0 calc(var(--pad) - 8px);
}
.toggle-nav { flex: none; }
#workspace-tools { display: flex; flex: 1; min-width: 0; align-items: center; gap: 14px; }
.admin-content {
  grid-area: main;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 30px var(--pad) 40px;
}
.admin-content:not(.workspace) > :deep(.admin-page) { max-width: 1650px; margin-inline: auto; }
.admin-content.workspace { overflow: hidden; padding: 0; }
@media(max-height: 800px) { .admin-layout { --bar: 58px; } .admin-content:not(.workspace) { padding-top: 23px; } }
@media(max-width: 1000px) { .admin-layout { --pad: 18px; } .admin-bar { gap: 10px; } }
</style>
