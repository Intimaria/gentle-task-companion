'use client';

import React, { useEffect } from "react";
import Link from "next/link";
import { useTranslation } from "../lib/i18n";

// Calm error screen: plain language in the active language, no technical message,
// no alarm colours, and a way to try again or reach crisis support.
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    // The technical detail stays in the console for debugging, not on screen.
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4">
      <section className="flex max-w-md flex-col items-center gap-4 rounded-2xl bg-white/90 p-8 text-center shadow">
        <h1 className="text-2xl font-bold text-gray-900">{t("errorTitle")}</h1>
        <p role="alert" className="text-gray-800">{t("errorBody")}</p>
        <button
          type="button"
          className="rounded bg-fuchsia-700 px-4 py-2 font-semibold text-white"
          onClick={() => reset()}
        >
          {t("tryAgain")}
        </button>
        <Link href="/crisis" className="text-fuchsia-900 underline">
          {t("crisisSupport")}
        </Link>
      </section>
    </main>
  );
}
