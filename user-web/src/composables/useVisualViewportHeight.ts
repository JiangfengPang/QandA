import { onBeforeUnmount, onMounted, type Ref } from 'vue';

const VIEWPORT_HEIGHT_VAR = '--practice-vvh';
const VIEWPORT_TOP_VAR = '--practice-vv-top';

function revealFocusedAnswer(scroller: HTMLElement | null) {
  const field = document.activeElement;
  if (!scroller || !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
    || !scroller.contains(field)) return;

  const area = scroller.getBoundingClientRect();
  const rect = field.getBoundingClientRect();
  const gap = 10;
  // Keep the document still. Only scroll the question if the keyboard clipped the field.
  if (rect.top < area.top + gap || rect.height + 2 * gap > area.height) {
    scroller.scrollTop += rect.top - area.top - gap;
  } else if (rect.bottom > area.bottom - gap) {
    scroller.scrollTop += rect.bottom - area.bottom + gap;
  }
}

export function useVisualViewportHeight(answerArea?: Readonly<Ref<HTMLElement | null>>) {
  let frame = 0;
  let previousHeight = 0;
  let focusChanged = false;

  function syncViewport() {
    frame = 0;
    const viewport = window.visualViewport;
    // Keep the layout stable while the user zooms or pans a magnified page.
    if (answerArea && viewport && viewport.scale > 1.01) return;
    const height = viewport?.height || window.innerHeight || document.documentElement.clientHeight;
    if (height <= 0) return;

    const style = document.documentElement.style;
    style.setProperty(VIEWPORT_HEIGHT_VAR, `${height}px`);
    if (answerArea) {
      // iOS can pan the visual viewport independently of its height while editing.
      style.setProperty(VIEWPORT_TOP_VAR, `${Math.max(0, viewport?.offsetTop ?? 0)}px`);
      if (focusChanged || height < previousHeight) revealFocusedAnswer(answerArea.value);
    }
    focusChanged = false;
    previousHeight = height;
  }

  function scheduleSync(event: Event) {
    if (event.type === 'focusin') focusChanged = true;
    if (!frame) frame = window.requestAnimationFrame(syncViewport);
  }

  onMounted(() => {
    syncViewport();
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', scheduleSync);
    window.addEventListener('pageshow', scheduleSync);
    window.visualViewport?.addEventListener('resize', scheduleSync);
    window.visualViewport?.addEventListener('scroll', scheduleSync, { passive: true });
    if (answerArea) document.addEventListener('focusin', scheduleSync);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('resize', scheduleSync);
    window.removeEventListener('orientationchange', scheduleSync);
    window.removeEventListener('pageshow', scheduleSync);
    window.visualViewport?.removeEventListener('resize', scheduleSync);
    window.visualViewport?.removeEventListener('scroll', scheduleSync);
    document.removeEventListener('focusin', scheduleSync);
    window.cancelAnimationFrame(frame);
    document.documentElement.style.removeProperty(VIEWPORT_HEIGHT_VAR);
    if (answerArea) document.documentElement.style.removeProperty(VIEWPORT_TOP_VAR);
  });
}
