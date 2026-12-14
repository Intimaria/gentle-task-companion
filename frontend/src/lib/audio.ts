// Small helpers for gentle audio: start at half volume, remember the last volume,
// fade in instead of a hard start, and never leave a rejected play() unhandled.

const VOLUME_KEY = "gtc-volume";
export const DEFAULT_VOLUME = 0.5;
const FADE_MS = 1500;

export function loadVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null) return DEFAULT_VOLUME;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function saveVolume(v: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(v));
  } catch {
    /* storage unavailable: volume just is not remembered */
  }
}

/**
 * Raises audio.volume from 0 to target() over 1.5 s. target is a function so a
 * volume change during the fade is respected. Returns a function that stops the fade.
 * Note: on iOS Safari, audio.volume is read-only, so there the fade has no effect.
 */
export function fadeIn(audio: HTMLAudioElement, target: () => number): () => void {
  const start = performance.now();
  audio.volume = 0;
  const id = window.setInterval(() => {
    const p = Math.min(1, (performance.now() - start) / FADE_MS);
    audio.volume = Math.max(0, Math.min(1, target() * p));
    if (p >= 1) window.clearInterval(id);
  }, 50);
  return () => window.clearInterval(id);
}

/** play() returns a promise that rejects if the browser blocks playback or the file fails. */
export async function safePlay(audio: HTMLAudioElement): Promise<boolean> {
  try {
    await audio.play();
    return true;
  } catch {
    return false;
  }
}
