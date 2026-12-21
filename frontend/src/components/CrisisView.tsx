'use client'
import React, { useCallback, useId, useState, useEffect, useRef } from "react";
import Link from "next/link";
import BreathingTimer from "./BreathingTimer";
import Dialog from "./Dialog";
import SoothingAudioModal from "./SoothingAudioModal";
import SoothingAudioMiniPlayer from "./SoothingAudioMiniPlayer";
import { useSoothingAudio, type SoothingSound } from "../hooks/useSoothingAudio";
import { SOOTHING_SOUNDS } from "../app/crisis/soothingSounds";
import { api } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import { useTranslation, usePageTitle, safeMessageAudioFor } from "../lib/i18n";
import { useAnnouncer } from "./Announcer";
import { DEFAULT_VOLUME, fadeIn, loadVolume, safePlay, saveVolume } from "../lib/audio";
import CatComfort from "./CatComfort";
import { takePendingCat } from "../lib/catFavorites";

/** Qué ofrece la pantalla como consuelo: la meditación grabada (hoy) o los gatitos (prueba). */
export type CrisisComfort = "meditation" | "cats";

export default function CrisisView({ comfort = "meditation" }: { comfort?: CrisisComfort }) {
  const { t, locale } = useTranslation();
  usePageTitle("crisisSupport");
  const { user } = useAuth();
  const { announce } = useAnnouncer();
  const [showModal, setShowModal] = useState(false);
  const [contact, setContact] = useState<{ name: string; phone: string } | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contactError, setContactError] = useState(false);
  const [isSafeMessagePlaying, setIsSafeMessagePlaying] = useState(false);
  const [isSafeMessagePaused, setIsSafeMessagePaused] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const safeMessageRef = useRef<HTMLAudioElement | null>(null);
  const stopSafeFade = useRef<(() => void) | null>(null);

  // Volvió de "Ingresar y guardar": guardar el gatito que había elegido antes de ingresar.
  const [pendingCatSaved, setPendingCatSaved] = useState<"saved" | "error" | null>(null);
  useEffect(() => {
    if (!user) return;
    const pending = takePendingCat();
    if (!pending) return;
    api
      .saveCatFavorite(pending.catId, pending.phrase)
      .then(() => {
        setPendingCatSaved("saved");
        announce(t("catSaved"));
      })
      .catch(() => {
        setPendingCatSaved("error");
        announce(t("catSaveError"));
      });
  }, [user, announce, t]);

  const contactTitleId = useId();
  const breathingTitleId = useId();
  const nameId = useId();
  const phoneId = useId();
  const hintId = useId();
  const transcriptId = useId();

  useEffect(() => {
    if (!user) return;
    async function loadContact() {
      try {
        const profile = await api.getProfile();
        if (profile.emergencyContact) {
          setContact(profile.emergencyContact);
          setName(profile.emergencyContact.name);
          setPhone(profile.emergencyContact.phone);
        }
      } catch {
        setContact(null);
      }
    }
    loadContact();
  }, [user]);

  const stopSafeMessage = useCallback(() => {
    stopSafeFade.current?.();
    if (safeMessageRef.current) {
      safeMessageRef.current.pause();
      safeMessageRef.current.currentTime = 0;
    }
    setIsSafeMessagePlaying(false);
    setIsSafeMessagePaused(false);
  }, []);

  async function handleSaveContact(name: string, phone: string) {
    if (!user) return;
    setContactError(false);
    try {
      const existing = await api.getProfile();
      await api.putProfile({ ...existing, emergencyContact: { name, phone } });
      setContact({ name, phone });
      setShowModal(false);
      announce(t("contactSaved"));
    } catch {
      setContactError(true);
    }
  }

  const [showBreathing, setShowBreathing] = useState(false);
  const [showSoothing, setShowSoothing] = useState(false);
  const [showCats, setShowCats] = useState(false);
  const catsTitleId = useId();

  // Start at 50 % (not 100 %) and remember the last volume the person chose.
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME);
  const volumeRef = useRef(DEFAULT_VOLUME);
  useEffect(() => {
    const v = loadVolume();
    volumeRef.current = v;
    setVolumeState(v);
  }, []);
  const setVolume = (v: number) => {
    volumeRef.current = v;
    setVolumeState(v);
    saveVolume(v);
  };
  const getVolume = useCallback(() => volumeRef.current, []);

  // Defaults locales + media que sube el admin (aditivo, público). Sonidos en bucle;
  // meditaciones habladas de una sola pasada. Los defaults van primero: los índices no se corren.
  const [sounds, setSounds] = useState<SoothingSound[]>(SOOTHING_SOUNDS);
  useEffect(() => {
    api.listMedia().then((r) => {
      const extra: SoothingSound[] = r.media.map((m) => ({
        name: m.name,
        url: m.url,
        icon: m.kind === "meditation" ? "🧘" : "🎵",
        loop: m.kind !== "meditation",
      }));
      if (extra.length) setSounds([...SOOTHING_SOUNDS, ...extra]);
    }).catch(() => {});
  }, []);

  const soothingAudio = useSoothingAudio(sounds, stopSafeMessage, getVolume);

  async function playSafeMessage() {
    soothingAudio.stop();
    // Created on tap, with the language active at that moment (es* -> Spanish recording).
    const src = `/audio/${safeMessageAudioFor(locale)}`;
    if (!safeMessageRef.current || !safeMessageRef.current.src.endsWith(src)) {
      safeMessageRef.current?.pause();
      safeMessageRef.current = new Audio(src);
      safeMessageRef.current.onended = () => {
        setIsSafeMessagePlaying(false);
        setIsSafeMessagePaused(false);
      };
    }
    const audio = safeMessageRef.current;
    audio.currentTime = 0;
    stopSafeFade.current?.();
    stopSafeFade.current = fadeIn(audio, getVolume);
    setIsSafeMessagePlaying(true);
    setIsSafeMessagePaused(false);
    if (!(await safePlay(audio))) {
      stopSafeFade.current?.();
      setIsSafeMessagePlaying(false);
    }
  }

  function pauseSafeMessage() {
    stopSafeFade.current?.();
    safeMessageRef.current?.pause();
    setIsSafeMessagePaused(true);
  }
  async function resumeSafeMessage() {
    if (!safeMessageRef.current) return;
    setIsSafeMessagePaused(false);
    if (!(await safePlay(safeMessageRef.current))) setIsSafeMessagePaused(true);
  }

  useEffect(() => {
    if (soothingAudio.audioRef.current) soothingAudio.audioRef.current.volume = volume;
    if (safeMessageRef.current) safeMessageRef.current.volume = volume;
  }, [volume, soothingAudio.audioRef]);

  // Stop audio when navigating away from the crisis page
  useEffect(() => {
    return () => {
      stopSafeMessage();
      soothingAudio.stop();
    };
  }, []);

  const canSave = Boolean(user && name && phone);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-gradient-to-br from-pink-200 via-fuchsia-100 to-violet-200 p-4 pb-32">
      <h1 className="mb-2 text-center text-3xl font-bold text-red-600 drop-shadow">{t("crisisSupport")}</h1>
      <p className="mb-4 max-w-xl text-center text-lg text-fuchsia-900">{t("crisisDescription")}</p>
      {pendingCatSaved && (
        <p className="rounded-xl bg-white/80 px-4 py-2 text-center text-fuchsia-900 shadow">
          {pendingCatSaved === "saved" ? (
            <>
              {t("catSaved")}{" "}
              <Link href="/perfil" className="font-semibold underline">{t("catSeeInProfile")}</Link>
            </>
          ) : (
            t("catSaveError")
          )}
        </p>
      )}
      {contact && (
        <div className="mt-4 flex flex-col gap-2">
          <a
            href={`https://wa.me/${contact.phone.replace(/\D/g, "")}?text=${encodeURIComponent(t("supportMessageText"))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded bg-green-200 px-6 py-3 text-center font-semibold text-green-900 shadow"
          >
            {t("messageWhatsApp", { name: contact.name })}
          </a>
          <a
            href={`sms:${contact.phone}?body=${encodeURIComponent(t("supportMessageText"))}`}
            className="inline-block rounded bg-blue-200 px-6 py-3 text-center font-semibold text-blue-900 shadow"
          >
            {t("messageSMS", { name: contact.name })}
          </a>
        </div>
      )}

      <div className="flex w-full max-w-2xl flex-col items-stretch justify-center gap-4 md:flex-row">
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-fuchsia-200 bg-fuchsia-100 px-6 py-4 font-semibold text-fuchsia-900 shadow transition hover:bg-fuchsia-200"
          onClick={() => setShowSoothing(true)}
        >
          <span className="text-3xl" aria-hidden="true">🎵</span>
          <span>{t("soothingSounds")}</span>
        </button>
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-blue-200 bg-blue-100 px-6 py-4 font-semibold text-blue-900 shadow transition hover:bg-blue-200"
          onClick={() => setShowBreathing(true)}
        >
          <span className="text-3xl" aria-hidden="true">🫧</span>
          <span>{t("breathingTimer")}</span>
        </button>
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-yellow-200 bg-yellow-100 px-6 py-4 font-semibold text-yellow-900 shadow transition hover:bg-yellow-200"
          onClick={() => setShowModal(true)}
        >
          <span className="text-3xl" aria-hidden="true">🤝</span>
          <span>{t("contactSafePerson")}</span>
        </button>
        {comfort === "meditation" && (
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-green-200 bg-green-100 px-6 py-4 font-semibold text-green-900 shadow transition hover:bg-green-200"
          onClick={playSafeMessage}
          disabled={isSafeMessagePlaying}
        >
          <span className="text-3xl" aria-hidden="true">🫂</span>
          <span>{t("playSafeMeditation")}</span>
        </button>
        )}
        {comfort === "cats" && (
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-orange-200 bg-orange-100 px-6 py-4 font-semibold text-orange-900 shadow transition hover:bg-orange-200"
          onClick={() => setShowCats(true)}
        >
          <span className="text-3xl" aria-hidden="true">🐱</span>
          <span>{t("catOpen")}</span>
        </button>
        )}
      </div>


      {/* Transcript of the recorded message (WCAG 1.2.1): readable without sound.
          Hidden until "safeMessageTranscript" has real text in the locale files
          (today it is "" in en, es and es-ES). */}
      {comfort === "meditation" && t("safeMessageTranscript").trim() && (
      <div className="flex w-full max-w-2xl flex-col items-center gap-2">
        <button
          type="button"
          aria-expanded={showTranscript}
          aria-controls={transcriptId}
          onClick={() => setShowTranscript((v) => !v)}
          className="rounded-full border-2 border-green-800 bg-white/80 px-5 py-2 font-semibold text-green-900"
        >
          {showTranscript ? t("hideTranscript") : t("readTranscript")}
        </button>
        <section
          id={transcriptId}
          hidden={!showTranscript}
          aria-label={t("transcriptTitle")}
          className="w-full rounded-xl bg-white/90 p-4 text-gray-900 shadow"
        >
          {/* TODO(inti): transcribir. safe-message-es.mp3 dura unos 19 minutos y
              safe-message.mp3 unos 5; el texto real va en "safeMessageTranscript"
              (en, es y, si cambia, es-ES). Mientras la clave esté vacía, este bloque no se muestra. */}
          <p className="whitespace-pre-line">{t("safeMessageTranscript")}</p>
        </section>
      </div>
      )}

      {/* Flotante solo con el diálogo de sonidos cerrado: con el diálogo abierto, lo de afuera queda inerte. */}
      {!showSoothing && (
      <SoothingAudioMiniPlayer
        {...soothingAudio}
        volume={volume}
        setVolume={setVolume}
        sound={
          soothingAudio.sound
            ? {
                ...soothingAudio.sound,
                icon: soothingAudio.sound.icon ?? "",
              }
            : null
        }
      />
      )}
      {(isSafeMessagePlaying || isSafeMessagePaused) && (
        <div className="fixed bottom-20 left-1/2 z-[9999] flex min-w-[280px] max-w-[95vw] -translate-x-1/2 items-center gap-3 rounded-full border-2 border-green-700 bg-white/95 px-5 py-3 shadow-2xl backdrop-blur-lg">
          <span className="text-3xl" aria-hidden="true">🫂</span>
          <span className="text-base font-semibold text-green-900">{t("safeMessageTitle")}</span>
          <button
            type="button"
            className="min-h-11 min-w-11 rounded-full bg-green-100 p-2 hover:bg-green-200"
            aria-label={isSafeMessagePaused ? t("play") : t("pause")}
            onClick={isSafeMessagePaused ? resumeSafeMessage : pauseSafeMessage}
          >
            {isSafeMessagePaused ? (
              <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5v14l11-7L7 5z" fill="#15803d"/></svg>
            ) : (
              <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="5" width="4" height="14" rx="2" fill="#15803d"/><rect x="14" y="5" width="4" height="14" rx="2" fill="#15803d"/></svg>
            )}
          </button>
          <button
            type="button"
            className="min-h-11 min-w-11 rounded-full bg-green-100 p-2 hover:bg-green-200"
            aria-label={t("stop")}
            onClick={stopSafeMessage}
          >
            <svg width="24" height="24" fill="none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="6" width="12" height="12" rx="3" fill="#15803d"/></svg>
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label={t("volume")}
            className="h-6 w-24 accent-green-700"
          />
        </div>
      )}
      <div className="mt-8">
        {/* A single link styled as a button (no <button> inside <a>). */}
        <Link href="/" className="mt-2 inline-block rounded bg-fuchsia-200 px-6 py-2 font-semibold text-fuchsia-900 shadow">
          {t("imOkTakeMeBack")}
        </Link>
      </div>

      <Dialog open={showBreathing} onClose={() => setShowBreathing(false)} titleId={breathingTitleId}>
        {showBreathing && <BreathingTimer cycles={3} titleId={breathingTitleId} />}
        <button
          type="button"
          className="mt-4 rounded bg-fuchsia-200 px-6 py-2 font-semibold text-fuchsia-900 shadow"
          onClick={() => setShowBreathing(false)}
        >
          {t("close")}
        </button>
      </Dialog>

      <Dialog
        open={showModal}
        onClose={() => {
          setContactError(false);
          setShowModal(false);
        }}
        titleId={contactTitleId}
        className="!items-stretch"
      >
        <h2 id={contactTitleId} className="mb-3 text-lg font-bold text-gray-900">
          {contact ? t("updateSafeContact") : t("addSafeContact")}
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) handleSaveContact(name, phone);
          }}
          className="flex flex-col"
        >
          <label htmlFor={nameId} className="mb-1 text-sm font-medium text-gray-800">
            {t("contactNameLabel")}
          </label>
          <input
            id={nameId}
            maxLength={100}
            className="mb-3 w-full rounded border border-gray-500 px-2 py-2"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
          <label htmlFor={phoneId} className="mb-1 text-sm font-medium text-gray-800">
            {t("contactPhoneLabel")}
          </label>
          <input
            id={phoneId}
            maxLength={32}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="mb-2 w-full rounded border border-gray-500 px-2 py-2"
            placeholder={t("phonePlaceholder")}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {/* Say why "Save" is disabled instead of leaving the person guessing. */}
          <p id={hintId} className="mb-2 text-sm text-gray-700">
            {!user ? t("contactNeedsSignIn") : !canSave ? t("contactSaveHint") : ""}
          </p>
          {contactError && (
            <p role="alert" className="mb-2 text-sm font-medium text-red-700">
              {t("contactSaveError")}
            </p>
          )}
          <button
            type="submit"
            className="mt-2 w-full rounded bg-green-700 py-2 font-semibold text-white disabled:opacity-60"
            disabled={!canSave}
            aria-describedby={hintId}
          >
            {t("saveContact")}
          </button>
          <button
            type="button"
            className="mt-2 w-full py-2 text-gray-700"
            onClick={() => setShowModal(false)}
          >
            {t("cancel")}
          </button>
        </form>
      </Dialog>

      <SoothingAudioModal
        open={showSoothing}
        onClose={() => {
          soothingAudio.stop();
          setShowSoothing(false);
        }}
        sounds={sounds}
        {...soothingAudio}
      >
        <SoothingAudioMiniPlayer
          inline
          {...soothingAudio}
          volume={volume}
          setVolume={setVolume}
          sound={
            soothingAudio.sound
              ? {
                  ...soothingAudio.sound,
                  icon: soothingAudio.sound.icon ?? "",
                }
              : null
          }
        />
      </SoothingAudioModal>

      {comfort === "cats" && (
        <Dialog open={showCats} onClose={() => setShowCats(false)} titleId={catsTitleId}>
          {showCats && <CatComfort titleId={catsTitleId} />}
          <button
            type="button"
            className="mt-4 rounded bg-fuchsia-200 px-6 py-2 font-semibold text-fuchsia-900 shadow"
            onClick={() => setShowCats(false)}
          >
            {t("close")}
          </button>
        </Dialog>
      )}
    </main>
  );
}
