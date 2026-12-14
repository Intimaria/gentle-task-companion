'use client'
import React, { forwardRef } from "react";

type CommCardProps = {
  phrase: string;
  onClick?: () => void;
};

// The visible phrase is the accessible name; no aria-label needed (it could drift).
const CommCard = forwardRef<HTMLButtonElement, CommCardProps>(function CommCard({ phrase, onClick }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className="w-full rounded-xl bg-fuchsia-100 px-4 py-8 text-xl font-semibold text-fuchsia-900 shadow transition-all hover:bg-fuchsia-200"
      onClick={onClick}
    >
      {phrase}
    </button>
  );
});

export default CommCard;
