'use client'
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "../lib/i18n";

/** Pages that already are the crisis screen: the button would only cover their title. */
const CRISIS_PAGES = new Set(["/crisis", "/crisis-gatos"]);

/**
 * The crisis button, on every screen except the crisis pages themselves.
 * It is a single link styled as a button (no <button> nested inside <a>).
 * Rendered first in <body>, so it is the first thing Tab or a screen reader reaches.
 */
export default function CrisisLink() {
  const { t } = useTranslation();
  const pathname = usePathname() || "/";
  if (CRISIS_PAGES.has(pathname.replace(/\/+$/, ""))) return null;
  return (
    <Link
      href="/crisis"
      className="crisis-link fixed right-6 z-50 rounded-full bg-red-700 px-6 py-3 font-semibold text-white shadow-lg transition hover:bg-red-800"
    >
      {t("crisisButton")}
    </Link>
  );
}
