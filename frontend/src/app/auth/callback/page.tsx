"use client";
import React, { useEffect } from "react";
import { userManager } from "../../../lib/oidc";
import { safeReturnTo } from "../../../lib/returnTo";
import { useTranslation, usePageTitle } from "../../../lib/i18n";

export default function AuthCallback() {
  const { t } = useTranslation();
  usePageTitle("signingIn");
  useEffect(() => {
    userManager.signinRedirectCallback()
      .then((u) => { window.location.replace(safeReturnTo((u?.state as { returnTo?: unknown } | undefined)?.returnTo)); })
      .catch(() => { window.location.replace("/"); });
  }, []);
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <div className="flex flex-col items-center gap-6 rounded-3xl bg-white/70 px-10 py-8">
        <span className="text-6xl" aria-hidden="true">🌸</span>
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-fuchsia-900" aria-hidden="true" />
        <p role="status" className="text-lg font-semibold tracking-wide text-fuchsia-900">{t("signingIn")}</p>
      </div>
    </main>
  );
}
