'use client'
import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "../lib/i18n";

/*
 * Two shared pieces of feedback, mounted once in the layout:
 *
 * 1. announce(text): a visually hidden status region (role="status", polite).
 *    Screen readers read the text without moving focus. For "Mood saved", "Task added"...
 *
 * 2. offerUndo({...}): a visible notice with an "Undo" button for 8 seconds.
 *    Deleting is postponed until the notice expires; "Undo" cancels it.
 */

type UndoOffer = {
  message: string;
  /** Runs if the person does not undo (when the notice expires or the page is hidden). */
  commit: () => void | Promise<void>;
  /** Runs if the person presses Undo. */
  undo: () => void;
  /** Where focus goes when the notice disappears (the deleted control no longer exists). */
  focusAfter?: () => HTMLElement | null;
};

type Ctx = {
  announce: (text: string) => void;
  offerUndo: (offer: UndoOffer) => void;
};

const AnnouncerContext = createContext<Ctx>({ announce: () => {}, offerUndo: () => {} });

export const UNDO_MS = 8000;

export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const [offer, setOffer] = useState<UndoOffer | null>(null);
  const offerRef = useRef<UndoOffer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);

  const announce = useCallback((text: string) => {
    // Clear first so the same text twice in a row is announced again.
    setMessage("");
    window.setTimeout(() => setMessage(text), 60);
  }, []);

  const finish = useCallback((run: "commit" | "undo") => {
    const current = offerRef.current;
    if (!current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    offerRef.current = null;
    const hadFocus = undoButton.current === document.activeElement;
    setOffer(null);
    if (run === "commit") void current.commit();
    else current.undo();
    if (hadFocus) {
      window.setTimeout(() => current.focusAfter?.()?.focus(), 0);
    }
  }, []);

  const offerUndo = useCallback(
    (next: UndoOffer) => {
      // Only one notice at a time: a pending deletion is committed before the next one.
      if (offerRef.current) finish("commit");
      offerRef.current = next;
      setOffer(next);
      announce(next.message);
      timer.current = setTimeout(() => finish("commit"), UNDO_MS);
    },
    [announce, finish]
  );

  // The deleted control disappears; put focus on "Undo" so keyboard users are not lost.
  useEffect(() => {
    if (offer) undoButton.current?.focus();
  }, [offer]);

  // If the page is closed or hidden while a notice is open, do the deletion now.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") finish("commit");
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [finish]);

  return (
    <AnnouncerContext.Provider value={{ announce, offerUndo }}>
      {children}
      <div role="status" aria-live="polite" className="sr-only">
        {message}
      </div>
      {offer && (
        <div className="fixed bottom-24 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-4 rounded-xl bg-gray-900 px-4 py-3 text-white shadow-2xl">
          <p className="text-sm">{offer.message}</p>
          <button
            ref={undoButton}
            type="button"
            onClick={() => finish("undo")}
            className="min-h-11 rounded-lg bg-white px-4 py-2 font-semibold text-gray-900 hover:bg-gray-100"
          >
            {t("undo")}
          </button>
        </div>
      )}
    </AnnouncerContext.Provider>
  );
}

export function useAnnouncer() {
  return useContext(AnnouncerContext);
}
