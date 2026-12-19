'use client'
// Gatitos de cataas.com para la pantalla de crisis (página de prueba /crisis-gatos/).
// Diseño elegido: "la foto primero" (docs/design/crisis-gatos/a-foto-primero.png).
//  1. Al aparecer, se carga un gatito tierno (etiqueta cute) sin que la persona haga nada.
//  2. "Otro gatito" trae otro.
//  3. "Agregar una frase" abre un campo; la frase la escribe cataas sobre EL MISMO gatito
//     (se pide primero el id con ?json=true y después /cat/<id>/says/<frase>).
// Siempre fotos, nunca gif (los gif tardan 17-30 s y pesan 2-4 MB; medido 2026-12-19).
// La imagen la pide el navegador directo a cataas: no pasa por el backend. Sin conexión no hay gatitos.
import React, { useCallback, useEffect, useId, useState } from "react";
import { useTranslation } from "../lib/i18n";

const CATAAS = "https://cataas.com";
const MAX_PHRASE = 60;
const SIZE = "width=600&height=600&fit=cover";

/** URL de la imagen de un gatito puntual, con o sin frase. */
export function catImageUrl(id: string, phrase: string): string {
  const says = phrase ? `/says/${encodeURIComponent(phrase)}` : "";
  return `${CATAAS}/cat/${encodeURIComponent(id)}${says}?${SIZE}`;
}

type Status = "loading" | "ok" | "error";

export default function CatComfort() {
  const { t } = useTranslation();
  const titleId = useId();
  const phraseId = useId();
  const editorId = useId();
  const [online, setOnline] = useState(true);
  const [catId, setCatId] = useState<string | null>(null);
  const [phrase, setPhrase] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<Status>("loading");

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

  // Pide a cataas un gatito tierno al azar y se queda con su id.
  const newCat = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await fetch(`${CATAAS}/cat/cute?json=true&_=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { id?: string };
      if (!data.id) throw new Error("no id");
      setCatId(data.id);
    } catch {
      setStatus("error");
    }
  }, []);

  // La foto primero: un gatito apenas aparece la sección (si hay conexión).
  useEffect(() => {
    if (online && catId === null) void newCat();
  }, [online, catId, newCat]);

  function applyPhrase() {
    const p = draft.trim().slice(0, MAX_PHRASE);
    if (p === phrase) return;
    setPhrase(p);
    setStatus("loading");
  }

  function removePhrase() {
    setDraft("");
    if (phrase) {
      setPhrase("");
      setStatus("loading");
    }
  }

  const src = catId ? catImageUrl(catId, phrase) : null;
  const alt = phrase ? t("catAltPhrase", { phrase }) : t("catAlt");

  return (
    <section
      aria-labelledby={titleId}
      className="flex w-full max-w-md flex-col items-center gap-3 rounded-xl border border-orange-200 bg-orange-50/90 p-4 text-orange-950 shadow"
    >
      <h2 id={titleId} className="text-xl font-semibold">
        <span aria-hidden="true">🐱 </span>
        {t("catComfort")}
      </h2>

      {!online ? (
        <p role="status">{t("catOffline")}</p>
      ) : (
        <>
          {/* Foto: como mucho 360 px, cuadrada, centrada. No ocupa toda la pantalla. */}
          <div className="relative aspect-square w-full max-w-[360px] overflow-hidden rounded-2xl bg-orange-100">
            {src && status !== "error" && (
              <img
                key={src}
                src={src}
                alt={alt}
                onLoad={() => setStatus("ok")}
                onError={() => setStatus("error")}
                className="h-full w-full object-cover"
              />
            )}
          </div>

          <p role="status" className="min-h-6 text-sm">
            {status === "loading" ? t("catLoading") : status === "error" ? t("catError") : ""}
          </p>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void newCat()}
              className="min-h-11 rounded-full bg-orange-300 px-5 py-2 font-semibold text-orange-950 shadow hover:bg-orange-400"
            >
              <span aria-hidden="true">🐱 </span>
              {t("catAnother")}
            </button>
            <button
              type="button"
              aria-expanded={editing}
              aria-controls={editorId}
              onClick={() => setEditing((v) => !v)}
              className="min-h-11 rounded-full border-2 border-orange-300 bg-white px-5 py-2 font-semibold text-orange-900"
            >
              <span aria-hidden="true">✏️ </span>
              {t("catAddPhrase")}
            </button>
          </div>

          <div id={editorId} hidden={!editing} className="w-full">
            <label htmlFor={phraseId} className="mb-1 block font-medium">
              {t("catPhraseLabel")}
            </label>
            <input
              id={phraseId}
              type="text"
              value={draft}
              maxLength={MAX_PHRASE}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyPhrase();
              }}
              className="w-full rounded-lg border-2 border-orange-300 bg-white px-3 py-2 text-gray-900"
            />
            <p className="mt-1 text-sm text-orange-900">{t("catPhraseHint")}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={applyPhrase}
                className="min-h-11 rounded-full bg-orange-300 px-5 py-2 font-semibold text-orange-950 shadow hover:bg-orange-400"
              >
                {t("catApplyPhrase")}
              </button>
              {phrase && (
                <button
                  type="button"
                  onClick={removePhrase}
                  className="min-h-11 rounded-full border-2 border-orange-300 bg-white px-5 py-2 font-semibold text-orange-900"
                >
                  {t("catRemovePhrase")}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
