'use client'
import React, { useEffect, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  /** id of the visible title inside the dialog (becomes its accessible name). */
  titleId: string;
  children: ReactNode;
  /** Extra classes for the inner panel. */
  className?: string;
  /**
   * Called on Escape before the dialog closes. Call e.preventDefault() to keep it
   * open (for example to leave a sub-view first).
   */
  onCancel?: (e: React.SyntheticEvent<HTMLDialogElement>) => void;
};

/**
 * Modal dialog on top of the native <dialog> element.
 *
 * showModal() gives for free: focus moves inside, Tab stays inside, Escape closes,
 * and the rest of the page becomes inert (not reachable by keyboard or screen reader).
 * This component adds the missing piece: focus goes back to the control that opened it.
 */
export default function Dialog({ open, onClose, titleId, children, className = "", onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d || !open) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
      if (!opener) return;
      const restore = () => {
        if (opener.isConnected && (document.activeElement === document.body || !document.activeElement)) opener.focus();
      };
      if (opener.isConnected) opener.focus();
      // Leaving fullscreen (communication cards) finishes asynchronously and can drop
      // focus to <body> after this point; check again on the next frames.
      requestAnimationFrame(() => {
        restore();
        window.setTimeout(restore, 150);
      });
    };
  }, [open]);

  return (
    // Clicking the backdrop closes the dialog. The keyboard equivalent is Escape,
    // which <dialog> handles natively, so the click handler needs no key handler.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => onCancel?.(e)}
      onClose={() => onClose()}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-black/40"
    >
      <div className={`flex flex-col items-center p-6 sm:p-8 ${className}`}>{children}</div>
    </dialog>
  );
}
