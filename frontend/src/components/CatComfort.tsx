'use client'
// Gatitos de cataas.com para la pantalla de crisis (página de prueba /crisis-gatos/).
// Diseño elegido: "la foto primero" (docs/design/crisis-gatos/a-foto-primero.png).
//  1. Al aparecer, se carga un gatito tierno (etiqueta cute) sin que la persona haga nada.
//  2. "Otro gatito" trae otro.
//  3. "Agregar una frase" abre un campo; la frase la escribe cataas sobre EL MISMO gatito
//     (se pide primero el id con ?json=true y después /cat/<id>/says/<frase>).
// Siempre fotos, nunca gif (los gif tardan 17-30 s y pesan 2-4 MB; medido 2026-12-19).
// La imagen la pide el navegador directo a cataas: no pasa por el backend. Sin conexión no hay gatitos.
import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "../lib/i18n";
import { useAuth } from "../hooks/useAuth";
import { api } from "../lib/api";
import { catImageUrl, setPendingCat } from "../lib/catFavorites";

const CATAAS = "https://cataas.com";
const MAX_PHRASE = 60;
// Robustez (fallas medidas en uso real): los gif de la etiqueta cute (~4%) tardan 20-30 s
// redimensionados y suelen fallar. Se saltean; y si una foto falla o tarda, se prueba otra.
const MAX_JSON_TRIES = 5;
const MAX_AUTO_RETRIES = 2;
const IMAGE_TIMEOUT_MS = 10_000;

export { catImageUrl };

type Status = "loading" | "ok" | "error";

/** titleId: el id del título lo pone el diálogo que contiene al componente. */
export default function CatComfort({ titleId: externalTitleId }: { titleId?: string } = {}) {
  const { t } = useTranslation();
  const ownTitleId = useId();
  const titleId = externalTitleId ?? ownTitleId;
  const retries = useRef(0);
  const { user, signIn } = useAuth();
  const askId = useId();
  // Guardar en el perfil: con sesión, directo; sin sesión, primero se explica y se ofrece ingresar.
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [askSignIn, setAskSignIn] = useState(false);
  const signInButton = useRef<HTMLButtonElement>(null);
  // El panel aparece debajo de los botones: llevarlo a la vista y poner el foco en su acción.
  useEffect(() => {
    if (!askSignIn) return;
    signInButton.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    signInButton.current?.focus({ preventScroll: true });
  }, [askSignIn]);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    try {
      const probe = new File([""], "gatito.jpg", { type: "image/jpeg" });
      setCanShare(typeof navigator.share === "function" && !!navigator.canShare?.({ files: [probe] }));
    } catch {
      setCanShare(false);
    }
  }, []);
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

  // Pide a cataas un gatito tierno al azar (que no sea gif) y se queda con su id.
  const newCat = useCallback(async (manual = true) => {
    if (manual) retries.current = 0;
    setStatus("loading");
    try {
      for (let i = 0; i < MAX_JSON_TRIES; i++) {
        const res = await fetch(`${CATAAS}/cat/cute?json=true&_=${Date.now()}-${i}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { id?: string; mimetype?: string };
        if (!data.id || data.mimetype === "image/gif") continue;
        setCatId(data.id);
        return;
      }
      throw new Error("only gifs");
    } catch {
      setStatus("error");
    }
  }, []);

  // Si la foto falla o tarda más de 10 s, probar otra sola (hasta 2 veces); después, avisar.
  const imageFailed = useCallback(() => {
    if (retries.current < MAX_AUTO_RETRIES) {
      retries.current += 1;
      void newCat(false);
    } else {
      setStatus("error");
    }
  }, [newCat]);

  // La foto primero: un gatito apenas aparece la sección (si hay conexión).
  useEffect(() => {
    if (online && catId === null) void newCat(true);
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

  // Cambió el gatito o la frase: lo guardado antes ya no es "este".
  useEffect(() => {
    setSave("idle");
    setAskSignIn(false);
  }, [catId, phrase]);

  const fileName = phrase ? `gatito-${phrase.toLowerCase().replace(/[^a-z0-9áéíóúñü]+/gi, "-").slice(0, 30)}.jpg` : "gatito.jpg";

  async function imageFile(): Promise<File> {
    const res = await fetch(src!, { cache: "force-cache" });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    return new File([blob], fileName, { type: blob.type || "image/jpeg" });
  }

  async function download() {
    if (!src) return;
    try {
      const file = await imageFile();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(src, "_blank", "noopener");
    }
  }

  async function share() {
    if (!src) return;
    try {
      await navigator.share({ files: [await imageFile()], title: t("catComfort") });
    } catch {
      /* la persona canceló o el navegador no pudo: no hace falta avisar */
    }
  }

  async function saveToProfile() {
    if (!catId) return;
    if (!user) {
      setAskSignIn(true);
      return;
    }
    setSave("saving");
    try {
      await api.saveCatFavorite(catId, phrase);
      setSave("saved");
    } catch {
      setSave("error");
    }
  }

  function signInAndSave() {
    if (!catId) return;
    setPendingCat({ catId, phrase });
    void signIn(window.location.pathname);
  }

  useEffect(() => {
    if (!src || status !== "loading") return;
    const timer = window.setTimeout(imageFailed, IMAGE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [src, status, imageFailed]);
  const alt = phrase ? t("catAltPhrase", { phrase }) : t("catAlt");

  return (
    <section aria-labelledby={titleId} className="flex w-full flex-col items-center gap-3 text-orange-950">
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
                onError={imageFailed}
                // Invisible hasta que carga: así no se ve el texto alternativo mientras espera.
                className={`h-full w-full object-cover transition-opacity ${status === "ok" ? "opacity-100" : "opacity-0"}`}
              />
            )}
          </div>

          <p role="status" className="min-h-6 text-sm">
            {status === "loading" ? t("catLoading") : status === "error" ? t("catError") : ""}
          </p>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void newCat(true)}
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

          {/* Quedarse con el gatito: bajar (sin cuenta), guardar en el perfil, compartir. */}
          {src && status === "ok" && (
            <div className="flex w-full flex-wrap justify-center gap-3 border-t border-orange-200 pt-3">
              <button
                type="button"
                onClick={() => void download()}
                className="min-h-11 rounded-full border-2 border-orange-300 bg-white px-4 py-2 font-semibold text-orange-900"
              >
                <span aria-hidden="true">⬇️ </span>
                {t("catDownload")}
              </button>
              <button
                type="button"
                onClick={() => void saveToProfile()}
                disabled={save === "saving" || save === "saved"}
                className="min-h-11 rounded-full border-2 border-orange-300 bg-white px-4 py-2 font-semibold text-orange-900 disabled:opacity-60"
              >
                <span aria-hidden="true">♡ </span>
                {t("catSaveProfile")}
              </button>
              {canShare && (
                <button
                  type="button"
                  onClick={() => void share()}
                  className="min-h-11 rounded-full border-2 border-orange-300 bg-white px-4 py-2 font-semibold text-orange-900"
                >
                  {t("catShare")}
                </button>
              )}
            </div>
          )}

          {askSignIn && (
            <div role="group" aria-labelledby={askId} className="w-full rounded-xl border border-fuchsia-300 bg-fuchsia-50 p-3 text-center">
              <p id={askId} className="text-sm text-fuchsia-950">{t("catNeedsAccount")}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-3">
                <button
                  ref={signInButton}
                  type="button"
                  onClick={signInAndSave}
                  className="min-h-11 rounded-full bg-fuchsia-700 px-4 py-2 font-semibold text-white"
                >
                  {t("catSignInAndSave")}
                </button>
                <button
                  type="button"
                  onClick={() => setAskSignIn(false)}
                  className="min-h-11 rounded-full border-2 border-fuchsia-300 bg-white px-4 py-2 font-semibold text-fuchsia-900"
                >
                  {t("catNotNow")}
                </button>
              </div>
            </div>
          )}

          <p role="status" className="min-h-5 text-sm text-fuchsia-900">
            {save === "saving" ? t("catSaving") : save === "saved" ? t("catSaved") : save === "error" ? t("catSaveError") : ""}
          </p>
        </>
      )}
    </section>
  );
}
