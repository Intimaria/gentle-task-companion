'use client'
// Gatitos de cataas.com para la pantalla de crisis (página de prueba /crisis-gatos/).
// La imagen la pide el navegador directo a cataas: no pasa por el backend.
// La frase la escribe la persona y la dibuja cataas (/says/). Sin conexión no hay gatitos.
// Siempre fotos (sin gif): los gif de cataas tardan 17-30 s y pesan 2-4 MB (medido 2026-12-19).
// Siempre etiqueta "cute" y 600x600 recortado (fit=cover): ~50-70 KB, menos de 2 s.
import React, { useEffect, useId, useState } from "react";
import { useTranslation } from "../lib/i18n";

const CATAAS = "https://cataas.com";
const MAX_PHRASE = 60;

// Tamaño fijo y frase legible: Verdana (más legible que Impact), fondo semitransparente
// detrás del texto para que contraste sobre cualquier foto.
const IMAGE_PARAMS = "width=600&height=600&fit=cover";
const TEXT_PARAMS = "font=Verdana&fontSize=44&fontColor=%23ffffff&fontBackground=%23000000aa";

/** Arma la URL de cataas: /cat/cute[/says/<frase>]?<tamaño>[&<texto>]&_=<nonce> */
export function catUrl(opts: { phrase: string; nonce: number }): string {
  let path = "/cat/cute";
  let params = IMAGE_PARAMS;
  if (opts.phrase) {
    path += `/says/${encodeURIComponent(opts.phrase)}`;
    params += `&${TEXT_PARAMS}`;
  }
  // `_` evita que el navegador reutilice la imagen anterior al pedir "otro".
  return `${CATAAS}${path}?${params}&_=${opts.nonce}`;
}

type Status = "idle" | "loading" | "ok" | "error";

export default function CatComfort() {
  const { t } = useTranslation();
  const phraseId = useId();
  const statusId = useId();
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

  function showCat() {
    const p = phrase.trim().slice(0, MAX_PHRASE);
    setRequest({ url: catUrl({ phrase: p, nonce: Date.now() }), phrase: p });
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
