<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronDown } from '@lucide/vue';
import SubjectCover from '../SubjectCover.vue';

type SubjectLink = { id: string; name: string; color?: string | null; detail: string };

const props = defineProps<{
  page: 'library' | 'wrongs' | 'favorites';
  subjects: SubjectLink[];
  selectedId: string;
}>();

const router = useRouter();
const route = useRoute();
const selected = computed(() => props.subjects.find(subject => subject.id === props.selectedId));

function subjectLink(subjectId: string) {
  return { name: props.page, query: { ...route.query, subjectId } };
}

function switchSubject(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  if (id !== props.selectedId) void router.push(subjectLink(id));
}
</script>

<template>
  <div class="directory">
    <aside class="directory-side">
      <header class="study-heading directory-heading">
        <h1>{{ page === 'library' ? '题库' : '复盘' }}</h1>
        <span v-if="subjects.length">{{ subjects.length }} 个科目</span>
      </header>
      <nav class="directory-nav" aria-label="选择科目">
        <RouterLink
          v-for="subject in subjects"
          :key="subject.id"
          :to="subjectLink(subject.id)"
          class="directory-choice"
          :class="{ 'is-selected': subject.id === selectedId }"
          :aria-current="subject.id === selectedId ? 'true' : 'false'"
        >
          <SubjectCover class="directory-book" :id="subject.id" :name="subject.name" :color="subject.color" />
          <span class="directory-label">
            <strong>{{ subject.name }}</strong>
            <span>{{ subject.detail }}</span>
          </span>
        </RouterLink>
      </nav>
    </aside>

    <section class="directory-content">
      <header v-if="selected" class="directory-header">
        <div class="directory-selected">
          <SubjectCover class="directory-current-book" :id="selected.id" :name="selected.name" :color="selected.color" />
          <div class="directory-title">
            <h2>{{ selected.name }}</h2>
            <ChevronDown aria-hidden="true" :size="19" />
            <select
              class="directory-select"
              aria-label="选择科目"
              name="subject"
              :value="selectedId"
              @change="switchSubject"
            >
              <option v-for="subject in subjects" :key="subject.id" :value="subject.id">
                {{ subject.name }}（{{ subject.detail }}）
              </option>
            </select>
          </div>
          <div class="directory-meta">
            <slot name="meta" />
          </div>
        </div>
        <div v-if="$slots.actions" class="directory-actions">
          <slot name="actions" />
        </div>
      </header>
      <slot />
    </section>
  </div>
</template>

<style scoped>
.directory {
  display: grid;
  grid-template-columns: clamp(238px, 24.5%, 285px) minmax(0, 1fr);
  column-gap: clamp(28px, 3.6vw, 56px);
  align-items: start;
}

.directory-side {
  position: sticky;
  top: calc(var(--study-header-height) + 28px);
  padding-right: clamp(18px, 2.1vw, 32px);
  border-right: 1px solid var(--line);
}

.directory-heading.study-heading {
  justify-content: flex-start;
  align-items: baseline;
  gap: 14px;
  margin: 0 0 24px;
}

.directory-heading span,
.directory-label > span,
.directory-meta {
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.directory-nav {
  display: grid;
  gap: 6px;
  max-height: calc(100dvh - var(--study-header-height) - 136px);
  overflow-y: auto;
  padding: 3px 3px 12px;
  margin: -3px;
}

.directory-choice {
  display: flex;
  align-items: center;
  gap: 15px;
  min-width: 0;
  padding: 14px;
  color: var(--ink);
  border-radius: 12px;
}

.directory-choice:hover {
  background: var(--wash);
}

.directory-choice.is-selected {
  color: var(--accent);
  background: #edf3ff;
}

.directory-book {
  flex-shrink: 0;
  width: 38px;
}

.directory-label {
  display: grid;
  gap: 4px;
  overflow-wrap: anywhere;
  line-height: 1.45;
}

.directory-label strong {
  font-size: 15px;
  font-weight: 600;
}

.directory-choice.is-selected .directory-label > span {
  color: #4168b6;
}

.directory-content,
.directory-selected {
  min-width: 0;
}

.directory-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: 20px;
  row-gap: 18px;
  margin-bottom: 25px;
}

.directory-title {
  display: flex;
  align-items: center;
  gap: 6px;
  position: relative;
}

.directory-title h2 {
  margin: 0;
  font-size: clamp(23px, 2vw, 28px);
  font-weight: 650;
  line-height: 1.38;
  overflow-wrap: anywhere;
}

.directory-selected .directory-current-book,
.directory-select,
.directory-title svg {
  display: none;
}

.directory-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px 15px;
  margin-top: 9px;
  font-size: 14px;
}

.directory-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.directory-actions:empty {
  display: none;
}

.directory-actions :deep(.study-button) {
  gap: 7px;
  flex: 1 0 auto;
  white-space: nowrap;
  padding-inline: clamp(11px, 1.1vw, 18px);
}

@media (max-width: 780px) {
  .directory {
    display: block;
  }

  .directory-side {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .directory-heading span,
  .directory-nav {
    display: none;
  }

  .directory-header {
    margin-bottom: 22px;
  }

  .directory-selected {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    column-gap: 15px;
  }

  .directory-selected .directory-current-book {
    display: block;
    width: 47px;
    grid-row: span 2;
  }

  .directory-title {
    width: fit-content;
    max-width: 100%;
    min-height: 38px;
    border-radius: 5px;
  }

  .directory-title h2 {
    font-size: 22px;
  }

  .directory-title svg {
    display: block;
    flex-shrink: 0;
    color: var(--muted);
  }

  .directory-title:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
  }

  .directory-select {
    display: block;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
    font-size: 16px;
  }

  .directory-meta {
    gap: 3px 12px;
    margin-top: 2px;
    font-size: 13px;
  }

  .directory-actions {
    gap: 7px;
  }
}

@media (max-width: 610px) {
  .directory-actions {
    width: 100%;
  }

  .directory-actions :deep(.study-button) {
    padding-inline: 6px;
    font-size: 14px;
    min-height: 44px;
  }
}

@media (max-width: 370px) {
  .directory-actions :deep(.study-button svg) {
    display: none;
  }
}
</style>
