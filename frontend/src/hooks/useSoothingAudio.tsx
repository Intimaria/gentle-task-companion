import { useRef, useState } from "react";
import { fadeIn, safePlay, DEFAULT_VOLUME } from "../lib/audio";

export type SoothingSound = {
  name: string;
  url: string;
  icon?: string;
  loop?: boolean; // ambientes en bucle (default); meditaciones habladas: false
};

export function useSoothingAudio(
  sounds: SoothingSound[],
  stopSafeMessage?: () => void,
  /** Current volume (0..1). Read on every fade step so changes are respected. */
  getVolume: () => number = () => DEFAULT_VOLUME
) {
  const [current, setCurrent] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopFade = useRef<(() => void) | null>(null);

  async function play(index: number) {
    stopSafeMessage?.();
    if (current !== index) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      audioRef.current = new Audio(sounds[index].url);
      audioRef.current.loop = sounds[index].loop ?? true;
      audioRef.current.onended = () => setIsPlaying(false);
      setCurrent(index);
    }
    const audio = audioRef.current;
    if (!audio) return;
    // Gentle start: fade in instead of starting at full volume.
    stopFade.current?.();
    stopFade.current = fadeIn(audio, getVolume);
    setIsPlaying(true);
    // If the browser blocks playback or the file fails, do not show "playing".
    if (!(await safePlay(audio))) {
      stopFade.current?.();
      setIsPlaying(false);
    }
  }

  function pause() {
    stopFade.current?.();
    audioRef.current?.pause();
    setIsPlaying(false);
  }

  function stop() {
    stopFade.current?.();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      setCurrent(null);
    }
  }

  // For persistent playback, expose the audioRef
  return {
    current,
    isPlaying,
    play,
    pause,
    stop,
    audioRef,
    sound: current !== null ? sounds[current] : null,
  };
}
