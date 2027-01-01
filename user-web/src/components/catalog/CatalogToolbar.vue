<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { Search, X } from '@lucide/vue';

defineProps<{ label: string; hideSearch?: boolean; resultCount: number }>();
const query = defineModel<string>({ required: true });
const field = useTemplateRef<HTMLInputElement>('field');

function clear() {
  query.value = '';
  field.value?.focus();
}
</script>

<template>
  <div class="catalog-toolbar">
    <nav :aria-label="label + '分类'" class="catalog-tabs">
      <slot />
    </nav>
    <div v-if="!hideSearch" class="catalog-search">
      <Search :size="17" aria-hidden="true" />
      <input
        ref="field"
        v-model="query"
        type="search"
        name="q"
        :aria-label="label"
        :placeholder="label + '…'"
        autocomplete="off"
        @keydown.esc.prevent="clear"
      />
      <button
        v-if="query"
        type="button"
        class="catalog-clear"
        aria-label="清除搜索"
        @click="clear"
      >
        <X :size="16" aria-hidden="true" />
      </button>
    </div>
    <span class="catalog-result-count" role="status">{{ resultCount }} 条结果</span>
  </div>
</template>

<style scoped>
.catalog-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 58px;
  border-bottom: 1px solid var(--line);
}

.catalog-tabs {
  display: flex;
  gap: clamp(16px, 2vw, 30px);
}

.catalog-result-count {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
}

.catalog-tabs :deep(a) {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 58px;
  color: var(--muted);
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
}

.catalog-tabs :deep(a:hover),
.catalog-tabs :deep(a[aria-current="true"]) {
  color: var(--accent);
}

.catalog-tabs :deep(a[aria-current="true"]) {
  font-weight: 650;
}

.catalog-tabs :deep(a[aria-current="true"]::after) {
  content: "";
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 3px;
  border-radius: 3px;
  background: currentColor;
}

.catalog-tabs :deep(small) {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.catalog-search {
  min-width: 0;
  flex: 0 1 216px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 12px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: var(--wash);
  color: var(--muted);
}

.catalog-search:focus-within {
  border-color: var(--accent);
  background: #fff;
  box-shadow: 0 0 0 3px #295ce51a;
}

.catalog-search input {
  flex: 1;
  min-width: 0;
  height: 36px;
  border: none;
  padding: 0;
  color: var(--ink);
  font-size: 14px;
  background: transparent;
}

.catalog-search input:focus-visible {
  outline: none;
}

.catalog-search svg {
  flex-shrink: 0;
}

.catalog-search input::placeholder {
  color: var(--muted);
}

.catalog-search input::-webkit-search-cancel-button {
  display: none;
}

.catalog-clear {
  display: grid;
  place-items: center;
  flex: 0 0 36px;
  height: 36px;
  color: inherit;
  border-radius: 8px;
}

.catalog-clear:hover {
  color: var(--accent);
}

@media (max-width: 600px) {
  .catalog-toolbar {
    flex-direction: column-reverse;
    align-items: stretch;
    gap: 2px;
  }

  .catalog-search {
    flex: auto;
  }

  .catalog-search input {
    height: 41px;
    font-size: 16px;
  }

  .catalog-clear {
    height: 41px;
    flex-basis: 44px;
  }

  .catalog-tabs {
    gap: 24px;
  }

  .catalog-tabs :deep(a) {
    min-height: 52px;
    font-size: 14px;
  }
}
</style>
