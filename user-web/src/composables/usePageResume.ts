import { onBeforeUnmount, onMounted } from 'vue';

// Browsers often emit both focus and visibilitychange for one tab switch.
export function usePageResume(refresh: () => void) {
  let frame: number | undefined;
  function schedule() {
    if (document.hidden || frame !== undefined) return;
    frame = window.requestAnimationFrame(() => {
      frame = undefined;
      if (!document.hidden) refresh();
    });
  }

  onMounted(() => {
    window.addEventListener('focus', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', schedule);
  });

  onBeforeUnmount(() => {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    window.removeEventListener('focus', schedule);
    window.removeEventListener('online', schedule);
    document.removeEventListener('visibilitychange', schedule);
  });
}
