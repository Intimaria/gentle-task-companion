'use client'
import React from "react";
import { useTranslation } from "../hooks/useTranslation";

interface SoothingAudioMiniPlayerProps {
  current: number | null;
  isPlaying: boolean;
  play: (index: number) => void;
  pause: () => void;
  stop: () => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  sound: { name: string; icon: string } | null;
  volume: number;
  setVolume: (v: number) => void;
  /** true = dentro de un diálogo (no flotante). Fuera del diálogo, el resto de la página queda inerte. */
  inline?: boolean;
}
function SoothingAudioMiniPlayer({
  current,
  isPlaying,
  play,
  pause,
  stop,
  sound,
  volume,
  setVolume,
  inline = false,
}: SoothingAudioMiniPlayerProps) {
  const { t } = useTranslation();
  if (!sound || current === null) return null;

  return (
    <div
      className={
        inline
          ? "mb-4 flex w-full items-center gap-2 rounded-full border-2 border-fuchsia-700 bg-white px-4 py-2"
          : "fixed bottom-4 left-1/2 z-[9999] flex min-w-[280px] max-w-[95vw] -translate-x-1/2 items-center gap-3 rounded-full border-2 border-fuchsia-700 bg-white/95 px-5 py-3 shadow-2xl backdrop-blur-lg"
      }
    >
      <span className="text-3xl" aria-hidden="true">
        {sound.icon}
      </span>
      {/* No truncation: long names wrap to two lines instead of being cut. */}
      <span className={`line-clamp-2 text-base font-semibold leading-tight text-fuchsia-900 ${inline ? "min-w-0 flex-1" : "max-w-[9rem]"}`}>{t(sound.name)}</span>
      {/* Play/Pause: the name changes with the action, without aria-pressed (APG). */}
      <button
        type="button"
        className="min-h-11 min-w-11 rounded-full bg-fuchsia-100 p-2 transition hover:bg-fuchsia-200"
        aria-label={isPlaying ? t("pause") : t("play")}
        onClick={() => (isPlaying ? pause() : play(current))}
      >
        {isPlaying ? (
          <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="5" width="4" height="14" rx="2" fill="#a21caf"/><rect x="14" y="5" width="4" height="14" rx="2" fill="#a21caf"/></svg>
        ) : (
          <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5v14l11-7L7 5z" fill="#a21caf"/></svg>
        )}
      </button>
      <button
        type="button"
        className="min-h-11 min-w-11 rounded-full bg-fuchsia-100 p-2 transition hover:bg-fuchsia-200"
        aria-label={t("stop")}
        onClick={stop}
      >
        <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="6" width="12" height="12" rx="3" fill="#a21caf"/></svg>
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        aria-label={t("volume")}
        className={`h-6 accent-fuchsia-700 ${inline ? "w-16" : "w-24"}`}
      />
    </div>
  );
}

export default SoothingAudioMiniPlayer;
