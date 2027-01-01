<script setup lang="ts">
import { subjectCoverStyle } from '../utils/subjectCover';

defineProps<{ id: string; name: string; color?: string | null }>();
</script>

<template>
  <span class="subject-cover" :style="subjectCoverStyle(id || name, color)" aria-hidden="true"></span>
</template>

<style scoped>
.subject-cover {
  display: inline-block;
  flex: none;
  width: 44px;
  aspect-ratio: 44 / 55;
  border-radius: 3px 5px 5px 3px;
  background-color: var(--cover-accent);
  background-color: color-mix(in srgb, var(--cover-tint, var(--cover-accent)) 70%, var(--cover-accent));
  isolation: isolate;
  box-shadow: inset 0 0 0 1px rgb(24 37 62 / 7%), 0 2px 3px rgb(24 37 62 / 12%);
  position: relative;
  overflow: hidden;
}

.subject-cover::before {
  content: '';
  position: absolute;
  inset: 0;
  background: url('/assets/study/covers.webp') var(--cover-x) center / 500% auto no-repeat;
  transform: scaleX(var(--cover-direction));
  mix-blend-mode: luminosity;
}

.subject-cover::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 7%;
  width: 1px;
  background: rgb(12 28 63 / 22%);
  box-shadow: 1px 0 rgb(255 255 255 / 24%);
}
</style>
