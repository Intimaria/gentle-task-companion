'use client'
// Gatitos de cataas.com para la pantalla de crisis (página de prueba /crisis-gatos/).
// La imagen la pide el navegador directo a cataas: no pasa por el backend.
// La frase la escribe la persona y la dibuja cataas (/says/). Sin conexión no hay gatitos.
import React, { useEffect, useId, useState } from "react";
import { useTranslation } from "../lib/i18n";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";

const CATAAS = "https://cataas.com";
const MAX_PHRASE = 60;

/** Arma la URL de cataas: /cat[/tags][/says/<frase>]?width=600&_=<nonce> */
export function catUrl(opts: { cute: boolean; gif: boolean; phrase: string; nonce: number }): string {
  const tags = [opts.gif ? "gif" : null, opts.cute ? "cute" : null].filter(Boolean).join(",");
  let path = "/cat";
  if (tags) path += `/${tags}`;
  if (opts.phrase) path += `/says/${encodeURIComponent(opts.phrase)}`;
  // `_` evita que el navegador reutilice la imagen anterior al pedir "otro".
  return `${CATAAS}${path}?width=600&_=${opts.nonce}`;
}

type Status = "idle" | "loading" | "ok" | "error";

export default function CatComfort() {
  const { t } = useTranslation();
  const reduceMotion = usePrefersReducedMotion();
  const phraseId = useId();
  const statusId = useId();
  const [cute, setCute] = useState(true);
  const [animated, setAnimated] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [request, setRequest] = useState<{ url: string; phrase: string } | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Con "reducir movimiento" activo no se ofrecen ni se piden gifs.
  const gif = animated && !reduceMotion;

  function showCat() {
    const p = phrase.trim().slice(0, MAX_PHRASE);
    setRequest({ url: catUrl({ cute, gif, phrase: p, nonce: Date.now() }), phrase: p });
    setStatus("loading");
  }

  const alt = request?.phrase ? t("catAltPhrase", { phrase: request.phrase }) : t("catAlt");

  return (
    <section
      aria-labelledby={`${statusId}-title`}
      className="flex w-full max-w-2xl flex-col items-center gap-4 rounded-xl border border-orange-200 bg-orange-50/90 p-4 text-orange-950 shadow"
    >
      <h2 id={`${statusId}-title`} className="text-xl font-semibold">
        <span aria-hidden="true">🐱 </span>
        {t("catComfort")}
      </h2>

      {!online ? (
        <p role="status">{t("catOffline")}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={cute} onChange={(e) => setCute(e.target.checked)} className="h-5 w-5" />
              {t("catCute")}
            </label>
            {!reduceMotion && (
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={animated} onChange={(e) => setAnimated(e.target.checked)} className="h-5 w-5" />
                {t("catAnimated")}
              </label>
            )}
          </div>

          <div className="flex w-full flex-col gap-1">
            <label htmlFor={phraseId} className="font-medium">
              {t("catPhraseLabel")}
            </label>
            <input
              id={phraseId}
              type="text"
              value={phrase}
              maxLength={MAX_PHRASE}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder={t("catPhrasePlaceholder")}
              className="rounded-lg border-2 border-orange-300 bg-white px-3 py-2 text-gray-900"
            />
          </div>

          <button
            type="button"
            onClick={showCat}
            className="min-h-11 rounded-full bg-orange-200 px-6 py-2 font-semibold text-orange-950 shadow hover:bg-orange-300"
          >
            {request ? t("catAnother") : t("catShow")}
          </button>

          <p id={statusId} role="status" className="min-h-6 text-sm">
            {status === "loading" ? t("catLoading") : status === "error" ? t("catError") : ""}
          </p>

          {request && status !== "error" && (
            <img
              key={request.url}
              src={request.url}
              alt={alt}
              onLoad={() => setStatus("ok")}
              onError={() => setStatus("error")}
              className="max-h-96 w-auto max-w-full rounded-xl shadow"
            />
          )}
        </>
      )}
    </section>
  );
}
