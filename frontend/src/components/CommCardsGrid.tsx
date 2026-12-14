'use client'
import React, { useEffect, useId, useRef, useState } from "react";
import CommCard from "./CommCard";
import Dialog from "./Dialog";
import { useTranslation } from "../lib/i18n";

const phrases = [
  "needBreak",
  "hugMe",
  "talkLater",
  "overwhelmed",
  "sitWithMe",
  "noTalking",
];

/**
 * Communication cards. Choosing a card shows it covering the whole screen, in large
 * high-contrast text, to show it to another person. Where the browser allows it
 * (not iPhone), it also asks for real fullscreen. "Read aloud" uses the device voice.
 *
 * Focus: choosing a card moves focus to the big card; "Done" or Escape returns to the
 * grid with focus on the same card; closing returns focus to the opener (Dialog).
 */
export default function CommCardsGrid({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, htmlLang } = useTranslation();
  const titleId = useId();
  const [focused, setFocused] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const bigCardRef = useRef<HTMLDivElement>(null);
  const [canSpeak, setCanSpeak] = useState(false);

  useEffect(() => {
    setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window);
  }, []);

  useEffect(() => {
    if (focused) bigCardRef.current?.focus();
  }, [focused]);

  function choose(key: string) {
    setFocused(key);
    const el = bigCardRef.current?.parentElement;
    // Real fullscreen where supported. iPhone only allows it for video, so there the
    // fixed full-screen layer below is what the person sees.
    if (el && document.fullscreenEnabled && !document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    }
  }

  function backToGrid() {
    const key = focused;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setFocused(null);
    if (key) window.setTimeout(() => cardRefs.current[key]?.focus(), 0);
  }

  function readAloud(text: string) {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = htmlLang;
    synth.speak(u);
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        setFocused(null);
        onClose();
      }}
      titleId={titleId}
      onCancel={(e) => {
        // Escape on the big card goes back to the grid instead of closing everything.
        if (focused) {
          e.preventDefault();
          backToGrid();
        }
      }}
      className="min-h-[350px] sm:max-w-lg"
    >
      <h2 id={titleId} className="mb-2 flex items-center gap-2 text-xl font-bold text-fuchsia-900">
        <span>{t("cardsTitle")}</span>
        <span className="text-2xl" aria-hidden="true">💬</span>
      </h2>
      <p className="mb-4 text-center text-sm text-gray-700">{t("useCardToCommunicate")}</p>
      <div className={`grid w-full grid-cols-1 gap-4 sm:grid-cols-2 ${focused ? "hidden" : ""}`}>
        {phrases.map((phraseKey) => (
          <CommCard
            key={phraseKey}
            ref={(el) => {
              cardRefs.current[phraseKey] = el;
            }}
            phrase={t(phraseKey)}
            onClick={() => choose(phraseKey)}
          />
        ))}
      </div>
      {!focused && (
        <button
          type="button"
          className="mt-4 rounded bg-fuchsia-200 px-6 py-2 font-semibold text-fuchsia-900 shadow"
          onClick={onClose}
        >
          {t("close")}
        </button>
      )}

      {/* Full-screen layer: plain white background, very large black text. */}
      <div
        className={`fixed inset-0 z-10 flex-col items-center justify-between gap-6 bg-white p-6 ${focused ? "flex" : "hidden"}`}
      >
        <div
          ref={bigCardRef}
          tabIndex={-1}
          role="region"
          aria-label={t("chosenCard")}
          className="flex w-full flex-1 items-center justify-center"
        >
          <p className="break-words text-center text-[min(12vw,6rem)] font-bold leading-tight text-gray-950">
            {focused ? t(focused) : ""}
          </p>
        </div>
        <div className="flex w-full max-w-xl flex-col gap-3 sm:flex-row">
          {canSpeak && focused && (
            <button
              type="button"
              onClick={() => readAloud(t(focused))}
              className="min-h-14 flex-1 rounded-xl bg-fuchsia-800 px-6 py-3 text-xl font-semibold text-white"
            >
              {t("readAloud")}
            </button>
          )}
          <button
            type="button"
            onClick={backToGrid}
            className="min-h-14 flex-1 rounded-xl border-2 border-gray-900 bg-white px-6 py-3 text-xl font-semibold text-gray-900"
          >
            {t("cardDone")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
