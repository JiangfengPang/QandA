<script setup lang="ts">
import StudyBrand from './StudyBrand.vue';
import '../styles/access.css';
</script>

<template>
  <main class="access-shell">
    <picture class="access-art" aria-hidden="true">
      <source media="(max-width: 760px)" srcset="/assets/study/campus.webp" />
      <img src="/assets/study/window.webp" alt="" width="1122" height="1402" fetchpriority="high" />
    </picture>
    <section class="access-content">
      <div class="access-column">
        <StudyBrand />
        <RouterView :key="$route.path" />
      </div>
    </section>
  </main>
</template>

<style scoped>
.access-shell {
  display: grid;
  grid-template-columns: 52fr 48fr;
}

.access-art {
  display: block;
  position: sticky;
  align-self: start;
  top: 0;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background-color: #e6f3fc;
}

.access-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 67%;
  display: block;
}

.access-content {
  display: grid;
  place-items: center;
  padding: 48px clamp(34px, 5.2vw, 104px);
}

.access-column { width: min(100%, 384px); }
.access-column > .study-brand {
  font-size: 30px;
  margin-bottom: clamp(36px, 6.6vh, 70px);
}
.access-column:has(.account-setup) > .study-brand { margin-bottom: 26px; }

@media (max-width: 760px) {
  .access-shell {
    display: block;
    padding: calc(24px + env(safe-area-inset-top)) var(--study-gutter) calc(32px + env(safe-area-inset-bottom));
    position: relative;
  }
  .access-content { padding: 0; }
  .access-art {
    position: static;
    width: min(100%, 390px);
    height: auto;
    margin: 0 auto 30px;
    background-color: transparent;
  }
  .access-art img { aspect-ratio: 2098 / 749; height: auto; }
  .access-column > .study-brand { margin-bottom: 23px; font-size: 22px; }
  .access-shell:has(.account-setup) .access-art { display: none; }
}

@media (min-width: 761px) and (max-height: 760px) {
  .access-content { padding-block: 28px; }
  .access-column > .study-brand { margin-bottom: 28px; }
}

@media (max-width: 760px) and (max-height: 760px) {
  .access-shell { padding-block: calc(16px + env(safe-area-inset-top)) calc(18px + env(safe-area-inset-bottom)); }
  .access-art { max-width: 43svh; margin-bottom: 18px; }
  .access-column > .study-brand { margin-bottom: 15px; }
}

@media (max-width: 760px) and (orientation: landscape) and (max-height: 500px) {
  .access-art { display: none; }
}
</style>
