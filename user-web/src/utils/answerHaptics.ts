const patterns = {
  select: 9,
  correct: 18,
  wrong: [22, 55, 22],
  perfect: [15, 50, 15, 50, 35]
};

export const supportsAnswerSwitch = typeof document !== 'undefined'
  && typeof navigator.vibrate !== 'function' && navigator.maxTouchPoints > 0
  && ('switch' in document.createElement('input') || /iPhone|iPad|iPod/.test(navigator.userAgent));

export function answerHaptics(enabled: boolean, event: keyof typeof patterns) {
  if (!enabled || document.hidden || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(patterns[event]);
  } catch {
    // Browsers can deny vibration even when the API is exposed.
  }
}
