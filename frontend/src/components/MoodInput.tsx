'use client'
import React, { useEffect, useState } from "react";
import Sparkle from "./Sparkle";
import { useTranslation } from "../hooks/useTranslation";
import { MOODS } from "../lib/moods";

interface Props {
  value: string | null;
  onChange: (value: string) => void;
}

/**
 * Mood picker with native radio buttons inside a fieldset. Native radios give,
 * without extra code: one Tab stop for the group, arrow keys to move, and the
 * "selected" state announced by screen readers.
 *
 * Arrow keys change the selection on every step, so the caller must not save on
 * every change (see the delayed save in app/page.tsx).
 */
export default function MoodInput({ value, onChange }: Props) {
  const { t } = useTranslation();
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (value) {
      setJustSaved(true);
      const timeout = setTimeout(() => setJustSaved(false), 500);
      return () => clearTimeout(timeout);
    }
  }, [value]);

  return (
    <fieldset>
      <legend className="sr-only">{t("mood")}</legend>
      <div className="mx-auto grid w-full max-w-xs grid-cols-2 gap-4 sm:grid-cols-3">
        {MOODS.map(({ label, value: moodValue, nameKey }) => {
          const checked = value === moodValue;
          return (
            <label key={moodValue} className="relative flex cursor-pointer flex-col items-center">
              <input
                type="radio"
                name="mood"
                value={moodValue}
                checked={checked}
                onChange={() => onChange(moodValue)}
                className="peer sr-only"
              />
              {/* Chosen: thicker dark border plus a check mark, not only a colour change. */}
              <span
                aria-hidden="true"
                className={`relative rounded-full p-3 text-3xl transition-colors duration-300 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fuchsia-900 ${
                  checked ? "border-[3px] border-pink-700 bg-pink-100 shadow" : "border-2 border-gray-500 bg-white hover:bg-pink-50"
                }`}
              >
                {label}
                {checked && (
                  <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-pink-700 text-sm font-bold text-white">
                    ✓
                  </span>
                )}
                {justSaved && checked && <Sparkle />}
              </span>
              <span className={`mt-1 select-none text-xs text-gray-800 ${checked ? "font-bold" : ""}`}>{t(nameKey)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
