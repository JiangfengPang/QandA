<script setup lang="ts">
import { subjectCoverStyle } from '../../../../user-web/src/utils/subjectCover';
import covers from '../../../../user-web/public/assets/study/covers.webp';

defineProps<{ id: string; color?: string | null }>();
</script>

<template>
  <span class="book-cover" aria-hidden="true" :style="subjectCoverStyle(id, color)">
    <i :style="{ backgroundImage: 'url(' + covers + ')' }"></i>
  </span>
</template>

<style scoped>
.book-cover {
  flex: none;
  position: relative;
  width: var(--book-width, 30px);
  aspect-ratio: 4 / 5;
  display: inline-block;
  border-radius: 2px 4px 4px 2px;
  overflow: hidden;
  isolation: isolate;
  background-color: var(--cover-accent);
  background-color: color-mix(in srgb, var(--cover-tint, var(--cover-accent)) 70%, var(--cover-accent));
  box-shadow: 0 1px 2px #18253e23;
}
i {
  position: absolute; inset: 0; background-position: var(--cover-x) center; background-size: 500% auto;
  mix-blend-mode: luminosity; transform: scaleX(var(--cover-direction));
}
.book-cover::after {
  content: ''; position: absolute; inset: 0 auto 0 8%; width: 1px; background: #1327463b; box-shadow: 1px 0 #ffffff4d;
}
</style>
