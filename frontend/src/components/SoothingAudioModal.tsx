'use client'
import React, { useId, type ReactNode } from "react";
import type { SoothingSound } from "../hooks/useSoothingAudio";
import { useTranslation } from "../hooks/useTranslation";
import Dialog from "./Dialog";

interface SoothingAudioModalProps {
  open: boolean;
  onClose: () => void;
  current: number | null;
  isPlaying: boolean;
  play: (index: number) => void;
  pause: () => void;
  sounds: SoothingSound[];
  /** Controles del sonido que suena (pausa, detener, volumen), dentro del diálogo. */
  children?: ReactNode;
}

export default function SoothingAudioModal({
  open,
  onClose,
  current,
  isPlaying,
  play,
  pause,
  sounds,
  children,
}: SoothingAudioModalProps) {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <Dialog open={open} onClose={onClose} titleId={titleId}>
      <h2 id={titleId} className="mb-2 text-xl font-bold text-fuchsia-900">
        {t("soothingSoundsTitle")}
      </h2>
      <p className="mb-4 text-center text-sm text-gray-700">{t("soothingSoundsDesc")}</p>
      {/* TODO(inti): spoken meditations uploaded from /admin have no transcript (WCAG 1.2.1).
          It needs a "transcript" field in the media API (backend), then show it here. */}
      <div className="mb-6 grid w-full grid-cols-2 gap-4">
        {sounds.map((s, i) => {
          const on = current === i && isPlaying;
          return (
            // Toggle button: the name is the sound and does not change; aria-pressed says
            // whether it is playing. The "Playing / Play" text is visual only.
            <button
              key={s.name}
              type="button"
              className={`flex flex-col items-center justify-center rounded-lg border-2 p-4 transition ${
                current === i ? "border-fuchsia-700 bg-fuchsia-50" : "border-gray-500 bg-gray-50"
              }`}
              aria-pressed={on}
              onClick={() => (on ? pause() : play(i))}
            >
              <span className="mb-2 text-3xl" aria-hidden="true">
                {s.icon}
              </span>
              <span className="font-medium text-fuchsia-900">{t(s.name)}</span>
              <span className="mt-2 text-xs text-gray-700" aria-hidden="true">
                {on ? (
                  <span className="inline-flex items-center gap-1 text-green-800">
                    <svg className="h-3 w-3 animate-pulse" fill="currentColor" viewBox="0 0 8 8" focusable="false">
                      <circle cx="4" cy="4" r="4" />
                    </svg>
                    {t("playing")}
                  </span>
                ) : (
                  t("play")
                )}
              </span>
            </button>
          );
        })}
      </div>
      {children}
      <button
        type="button"
        className="mt-2 rounded bg-fuchsia-200 px-6 py-2 font-semibold text-fuchsia-900 shadow"
        onClick={onClose}
      >
        {t("close")}
      </button>
    </Dialog>
  );
}
