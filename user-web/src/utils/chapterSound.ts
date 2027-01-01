import soundUrl from '../assets/chapter-fireworks.mp3';

// Unlock audio on the submit gesture, before waiting for the server.
export function prepareChapterSound() {
  if (!window.AudioContext || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return;
  }
  const stop = () => {
    if (context.state !== 'closed') void context.close().catch(() => {});
  };
  const ready = Promise.all([
    context.resume(),
    fetch(soundUrl).then(r => r.arrayBuffer()).then(bytes => context.decodeAudioData(bytes))
  ]).catch(() => null);

  return {
    stop,
    async play() {
      const start = performance.now();
      const result = await ready;
      if (!result || context.state !== 'running') return stop();
      const offset = (performance.now() - start) / 1000;
      const buffer = result[1];
      if (offset >= buffer.duration) return stop();
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0, offset);
    }
  };
}
export type ChapterSound = ReturnType<typeof prepareChapterSound>;
