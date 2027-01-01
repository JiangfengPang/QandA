<script setup lang="ts">
import { nextTick, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { Ellipsis } from '@lucide/vue';
import { ElDropdown, ElDropdownMenu } from 'element-plus/es/components/dropdown/index';
import 'element-plus/es/components/dropdown/style/css';

const props = defineProps<{ label: string; disabled?: boolean }>();

// Only mount the menu and its positioning listeners for the row in use.
const active = shallowRef(false);
const triggerId = useId();
const trigger = useTemplateRef('trigger');
const dropdown = useTemplateRef('dropdown');
async function openMenu() {
  if (active.value || props.disabled) return;
  active.value = true;
  await nextTick();
  dropdown.value?.handleOpen();
}

// Bind a single observer to the open row, including when its menu is teleported outside the list.
watch(active, (opened, _, onCleanup) => {
  if (!opened || !trigger.value) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) dropdown.value?.handleClose();
  });
  observer.observe(trigger.value);
  onCleanup(() => observer.disconnect());
});
</script>

<template>
  <button
    :id="triggerId" ref="trigger" type="button" class="more" :aria-label="label" :disabled="disabled" title="更多操作"
    aria-haspopup="menu" :aria-expanded="active" @click="openMenu" @keydown.down.prevent="openMenu"
  >
    <Ellipsis :size="17" aria-hidden="true" />
  </button>
  <ElDropdown
    v-if="active && !disabled" :id="triggerId" ref="dropdown" class="action-menu" trigger="click"
    virtual-triggering :virtual-ref="trigger ?? undefined" placement="bottom-end" :show-arrow="false"
    :popper-options="{ modifiers: [{ name: 'flip', options: { fallbackPlacements: ['top-end'] } }] }"
    @visible-change="active = $event"
    @vue:unmounted="active = false; trigger?.removeAttribute('aria-controls')"
  >
    <template #dropdown>
      <ElDropdownMenu class="row-menu"><slot /></ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

<style scoped>
.more {
  display: grid;
  place-items: center;
  width: 28px;
  height: 30px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #64758b;
  opacity: var(--action-visibility, 1);
  padding: 0;
  cursor: pointer;
}
.more:hover,
.more[aria-expanded="true"],
.more:focus-visible {
  opacity: 1;
  color: #285ce6;
  background: var(--action-hover, #e7efff);
}
.more:focus-visible { outline: 2px solid #285ce6; outline-offset: -2px; }
.action-menu { position: absolute; }
.row-menu { min-width: 140px; }
.row-menu :deep(.el-dropdown-menu__item) { gap: 10px; min-height: 36px; }
@media (hover: none), (pointer: coarse) {
  .more { opacity: 1; height: 42px; width: 38px; }
  .row-menu :deep(.el-dropdown-menu__item) { min-height: 44px; }
}
</style>
