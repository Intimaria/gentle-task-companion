'use client'
import React, { useId, useRef } from "react";
import Link from "next/link";
import TaskInput from "./TaskInput";
import MoodInput from "./MoodInput";
import CommCardsGrid from "./CommCardsGrid";
import Dialog from "./Dialog";
import { useDailyState } from "../hooks/useDailyState";
import { useState, useEffect } from "react";
import { useTranslation, usePageTitle } from "../lib/i18n";
import { useAuth } from "../hooks/useAuth";
import { useAnnouncer } from "./Announcer";
import { api } from "../lib/api";
import { moodEmoji, moodKey } from "../lib/moods";

// Utility: get local date as yyyy-mm-dd
function getLocalDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Insert `item` at `idx` (or at the end if the list got shorter). */
function insertAt<T>(list: T[], idx: number, item: T): T[] {
  const copy = [...list];
  copy.splice(Math.min(idx, copy.length), 0, item);
  return copy;
}

// Mood is saved this long after the last change. With native radios, arrow keys
// change the selection on every step; this avoids one record per step.
const MOOD_SAVE_DELAY_MS = 1500;

/**
 * Cómo se entra a la app sin sesión:
 *  - "wall": pantalla de bienvenida con "Ingresar" (la entrada actual de /).
 *  - "guestChoice": la misma pantalla, más "Entrar sin cuenta" (prueba: /prueba-entrada-1/).
 *  - "direct": la app directa, con un aviso para ingresar (prueba: /prueba-entrada-2/).
 * Sin sesión, tareas, ánimo y gratitud se guardan solo en este dispositivo (useDailyState).
 */
export type HomeEntry = "wall" | "guestChoice" | "direct";

export default function HomeView({ entry = "wall" }: { entry?: HomeEntry }) {
const { t } = useTranslation();
const { user, loading, signIn, signOut } = useAuth();
// Modo sin cuenta: directo en "direct"; en "guestChoice", al tocar "Entrar sin cuenta".
const [guest, setGuest] = useState(entry === "direct");
// Prueba: en las entradas de prueba no se muestran los animalitos; queda un espacio de descanso visual.
const showAnimals = entry === "wall";
usePageTitle(user || guest ? "pageTitleHome" : null);

const { announce, offerUndo } = useAnnouncer();
const [showCommCards, setShowCommCards] = useState(false);
const [showCompleted, setShowCompleted] = useState(false);
const [showGratitudes, setShowGratitudes] = useState(false);
const [state, setState] = useDailyState();

// API task IDs indexed parallel to state.tasks (needed for updateTask)
const [apiTaskIds, setApiTaskIds] = useState<(string | undefined)[]>([]);

// API gratitude createdAt timestamps indexed parallel to state.gratitudes (needed for deleteGratitude)
const [apiGratitudeIds, setApiGratitudeIds] = useState<(string | undefined)[]>([]);

// Track deleted completed tasks in session (local) state
const [deletedCompletedTasks, setDeletedCompletedTasks] = useState<string[]>([]);

// Companion animal modal state
const [companionUrl, setCompanionUrl] = useState<string | null>(null);
const [companionLoading, setCompanionLoading] = useState(false);
const [companionOpen, setCompanionOpen] = useState(false);
const [companionSpecies, setCompanionSpecies] = useState<string>("cat");
const [justSaved, setJustSaved] = useState(false);
const [savingFav, setSavingFav] = useState(false);
const [saveError, setSaveError] = useState(false);

// ¿El usuario es admin? El botón /admin se muestra condicionalmente (RBAC).
const [isAdmin, setIsAdmin] = useState(false);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const [_date] = useState(() => getLocalDateString());

const companionTitleId = useId();
const completedTitleId = useId();
const gratitudesTitleId = useId();
const newTaskId = useId();
const newGratitudeId = useId();
const tasksHeading = useRef<HTMLHeadingElement>(null);
const gratitudeHeading = useRef<HTMLHeadingElement>(null);

// Delayed mood save (see MOOD_SAVE_DELAY_MS).
const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
const pendingMood = useRef<string | null>(null);
const saveMood = async (mood: string) => {
  pendingMood.current = null;
  try {
    await api.addMood(mood);
    announce(t("moodSaved"));
  } catch {
    // ignore API error; local state already updated
  }
};
// If the page is left before the delay ends, save right away.
useEffect(() => () => {
  if (moodTimer.current) clearTimeout(moodTimer.current);
  if (pendingMood.current) void api.addMood(pendingMood.current).catch(() => {});
}, []);

// Load dashboard on login
useEffect(() => {
  if (!user?.id) return;
  api.getDashboard().then((dashboard) => {
    // Merge open + done tasks into local state
    const openTasks = dashboard.tasks.open.map(t => ({
      text: t.text,
      status: t.status,
      _id: t.id,
    }));
    const doneTasks = dashboard.tasks.done.map(t => ({
      text: t.text,
      status: "completed" as const,
      _id: t.id,
    }));
    const merged = [...openTasks, ...doneTasks];

    setState(s => ({
      ...s,
      tasks: merged.map(({ text, status }) => ({ text, status })),
      mood: dashboard.moods.length > 0 ? dashboard.moods[0].mood : s.mood,
      gratitudes: dashboard.gratitudes.map(g => g.text),
    }));
    setApiTaskIds(merged.map(t => t._id));
    setApiGratitudeIds(dashboard.gratitudes.map(g => g.createdAt));
  }).catch(() => {
    // If API fails, keep local state as-is
  });
}, [user]);

// /admin/whoami tira 403 si no sos admin → capturamos y ocultamos el link.
useEffect(() => {
  if (!user?.id) { setIsAdmin(false); return; }
  api.whoami().then(w => setIsAdmin(w.isAdmin)).catch(() => setIsAdmin(false));
}, [user]);

// Al cerrar sesión, limpiar el estado local para no dejar datos personales visibles.
const handleSignOut = async () => {
  setState({ tasks: [], mood: null, gratitudes: [], newTask: "", newGratitude: "" });
  setApiTaskIds([]);
  setApiGratitudeIds([]);
  await signOut();
};

  const saveFavorite = async () => {
    if (!companionUrl || savingFav) return; // evita doble/triple guardado
    setSavingFav(true);
    setSaveError(false);
    try {
      await api.saveCompanion(companionSpecies, companionUrl);
      setJustSaved(true);
    } catch {
      setSaveError(true);
    } finally {
      setSavingFav(false);
    }
  };

  const openCompanion = async (species: string) => {
    // Distinta especie → limpiar la imagen anterior (no mostrar el animal previo);
    // misma especie ("Otro") → mantenerla para una transición suave.
    setJustSaved(false);
    setSaveError(false);
    if (species !== companionSpecies) setCompanionUrl(null);
    setCompanionSpecies(species);
    setCompanionOpen(true);
    setCompanionLoading(true);
    try {
      const res = await api.getCompanion(species);
      setCompanionUrl(res.url);
    } catch {
      setCompanionUrl(null);
    } finally {
      setCompanionLoading(false);
    }
  };

  // Deleting is postponed 8 seconds and can be undone (WCAG 3.3.4).
  const deleteTaskAt = (idx: number) => {
    const task = state.tasks[idx];
    const tid = apiTaskIds[idx];
    setState(s => ({ ...s, tasks: s.tasks.filter((_, i) => i !== idx) }));
    setApiTaskIds(prev => prev.filter((_, i) => i !== idx));
    offerUndo({
      message: t("taskDeleted"),
      commit: async () => {
        if (task.status === "completed") setDeletedCompletedTasks(prev => [...prev, task.text]);
        if (tid) {
          try {
            await api.deleteTask(tid);
          } catch {
            // ignore API error; local state already updated
          }
        }
      },
      undo: () => {
        setState(s => ({ ...s, tasks: insertAt(s.tasks, idx, task) }));
        setApiTaskIds(prev => insertAt(prev, idx, tid));
      },
      focusAfter: () => tasksHeading.current,
    });
  };

  const deleteGratitudeAt = (idx: number) => {
    const g = state.gratitudes[idx];
    const gts = apiGratitudeIds[idx];
    setState(s => ({ ...s, gratitudes: s.gratitudes.filter((_, i) => i !== idx) }));
    setApiGratitudeIds(prev => prev.filter((_, i) => i !== idx));
    offerUndo({
      message: t("gratitudeDeleted"),
      commit: async () => {
        if (gts) {
          try {
            await api.deleteGratitude(gts);
          } catch {
            // ignore API error; local state already updated
          }
        }
      },
      undo: () => {
        setState(s => ({ ...s, gratitudes: insertAt(s.gratitudes, idx, g) }));
        setApiGratitudeIds(prev => insertAt(prev, idx, gts));
      },
      focusAfter: () => gratitudeHeading.current,
    });
  };

  const companionModal = (
    <Dialog open={companionOpen} onClose={() => setCompanionOpen(false)} titleId={companionTitleId} className="gap-4">
      <h2 id={companionTitleId} className="text-lg font-semibold text-fuchsia-800">
        {t("calmMoment")}
      </h2>
      {/* Caja de alto mínimo: el modal no salta entre cargando/imagen, y el texto puede crecer */}
      <div className="relative flex min-h-64 w-full items-center justify-center overflow-hidden rounded-xl bg-fuchsia-50">
        {companionUrl && (
          <img src={companionUrl} alt={t(`animalAlt_${companionSpecies}`)} className="max-h-64 max-w-full object-contain" />
        )}
        {companionLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-fuchsia-700" aria-hidden="true" />
          </div>
        )}
        {!companionUrl && !companionLoading && (
          <p className="text-sm text-gray-700">{t("couldntLoad")}</p>
        )}
        <p role="status" className="sr-only">{companionLoading ? t("loading") : ""}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {user && companionUrl && !companionLoading && (
          <button
            type="button"
            onClick={saveFavorite}
            disabled={justSaved || savingFav}
            className="rounded-full bg-fuchsia-700 px-4 py-2 font-semibold text-white transition hover:bg-fuchsia-800 disabled:opacity-60"
          >
            {savingFav
              ? t("savingAnimal")
              : justSaved
              ? t("savedAnimal")
              : t("saveAnimal")}
          </button>
        )}
        <button
          type="button"
          onClick={() => openCompanion(companionSpecies)}
          className="rounded-full bg-fuchsia-100 px-4 py-2 font-semibold text-fuchsia-800 transition hover:bg-fuchsia-200"
        >
          {t("another")}
        </button>
        <button
          type="button"
          onClick={() => setCompanionOpen(false)}
          className="rounded-full border border-gray-500 px-4 py-2 text-gray-700 transition hover:bg-gray-50"
        >
          {t("close")}
        </button>
      </div>
      <div role="status">
        {justSaved && (
          <p className="text-center text-sm text-fuchsia-800">
            {t("savedConfirmPre")}
            <Link href="/perfil" className="font-semibold underline hover:text-fuchsia-900">
              {t("savedConfirmLink")}
            </Link>
          </p>
        )}
      </div>
      {saveError && (
        <p role="alert" className="text-center text-sm text-red-700">
          {t("saveError")}
        </p>
      )}
    </Dialog>
  );

  const animalButtons = (
    <div className="flex flex-col items-center gap-2">
      <p className="text-xs text-gray-700">
        {t("calmMomentPrompt")}
      </p>
      <div className="flex gap-4">
        <button type="button" onClick={() => openCompanion("dog")} aria-label={t("animalDog")} className="min-h-11 min-w-11 rounded-full text-3xl transition hover:scale-110">🐶</button>
        <button type="button" onClick={() => openCompanion("cat")} aria-label={t("animalCat")} className="min-h-11 min-w-11 rounded-full text-3xl transition hover:scale-110">🐱</button>
        <button type="button" onClick={() => openCompanion("capybara")} aria-label={t("animalCapybara")} className="min-h-11 min-w-11 rounded-full text-3xl transition hover:scale-110">🦫</button>
      </div>
    </div>
  );

  // Show loading state
  if (loading) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-4 pb-24">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-700" aria-hidden="true"></div>
        <p role="status" className="text-gray-800">{t("loading")}</p>
      </main>
    );
  }

  // Deslogueado: pantalla de bienvenida (sin datos personales).
  if (!user && !guest) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
        <section className="w-full max-w-md bg-white/70 backdrop-blur rounded-3xl shadow-xl p-10 text-center flex flex-col items-center gap-4">
          <span className="text-6xl" aria-hidden="true">🌸</span>
          <h1 className="text-2xl font-bold text-fuchsia-800">Gentle Task Companion</h1>
          <p className="text-gray-700">
            {t("welcomeTagline")}
          </p>
          <button
            type="button"
            onClick={signIn}
            className="mt-2 w-full px-6 py-3 rounded-full bg-fuchsia-700 text-white text-lg font-semibold shadow-lg hover:bg-fuchsia-800 transition"
          >
            {t("signIn")}
          </button>
          {entry === "guestChoice" && (
            <button
              type="button"
              onClick={() => setGuest(true)}
              className="w-full rounded-full border-2 border-fuchsia-700 bg-white px-6 py-3 text-lg font-semibold text-fuchsia-800 transition hover:bg-fuchsia-50"
            >
              {t("guestEnter")}
            </button>
          )}
          <p className="text-xs text-gray-700">
            {entry === "guestChoice" ? t("guestNote") : t("privacyNote")}
          </p>
          {showAnimals && (
          <div className="mt-2">
            {animalButtons}
          </div>
          )}
        </section>
        <div className="text-center">
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-fuchsia-900">
            {t("aboutPreLink")} <Link href="/about" className="underline hover:text-fuchsia-700 transition">{t("aboutLink")}</Link>
          </span>
        </div>
        {/* Herramientas útiles sin login (no dependen del usuario). */}
        <button
          type="button"
          onClick={() => setShowCommCards(true)}
          className="flex items-center gap-2 bg-white/85 backdrop-blur rounded-full px-5 py-3 shadow-md text-fuchsia-800 font-semibold hover:bg-white transition"
        >
          <span className="text-2xl" aria-hidden="true">🗣️</span>
          <span className="text-sm">{t("nonVerbalCueCards")}</span>
        </button>
        <CommCardsGrid open={showCommCards} onClose={() => setShowCommCards(false)} />
        {companionModal}
      </main>
    );
  }

  const missingFields: string[] = [
    ...(!state.mood ? [t('mood')] : []),
    ...(state.tasks.length === 0 ? [t('chooseTasks')] : []),
    ...(state.gratitudes.length === 0 ? [t('gratitude')] : []),
  ];

  const addTask = async () => {
    if (!state.newTask.trim()) return;
    const text = state.newTask.trim();
    setState(s => ({
      ...s,
      tasks: [...s.tasks, { text, status: "not_started" }],
      newTask: "",
    }));
    announce(t("taskAdded"));
    // Persist to API if signed in
    if (user?.id) {
      try {
        const created = await api.addTask(text);
        setApiTaskIds(prev => [...prev, created.id]);
      } catch {
        setApiTaskIds(prev => [...prev, undefined]);
      }
    } else {
      setApiTaskIds(prev => [...prev, undefined]);
    }
  };

  const addGratitude = async () => {
    if (!state.newGratitude.trim()) return;
    const text = state.newGratitude.trim();
    setState(s => ({
      ...s,
      gratitudes: [...s.gratitudes, text],
      newGratitude: "",
    }));
    announce(t("gratitudeAdded"));
    if (user?.id) {
      try {
        const created = await api.addGratitude(text);
        setApiGratitudeIds(prev => [...prev, created.createdAt]);
      } catch {
        setApiGratitudeIds(prev => [...prev, undefined]);
      }
    } else {
      setApiGratitudeIds(prev => [...prev, undefined]);
    }
  };

  return (
    <>
    <main className="flex flex-col min-h-dvh items-center justify-start gap-8 p-4 pt-24 pb-28">
      {/* Page heading for screen readers; the sections below keep their visible h2. */}
      <h1 className="sr-only">{t("pageTitleHome")}</h1>

      {/* Sin cuenta: aviso honesto y una forma de ingresar, sin bloquear nada. */}
      {!user && (
        <section className="w-full max-w-md rounded-xl border border-fuchsia-300 bg-white/85 p-4 text-center shadow">
          <p className="text-sm text-gray-800">{t("guestNote")}</p>
          <button
            type="button"
            onClick={signIn}
            className="mt-3 rounded-full bg-fuchsia-700 px-5 py-2 font-semibold text-white shadow transition hover:bg-fuchsia-800"
          >
            {t("guestSignIn")}
          </button>
        </section>
      )}

      <section className="w-full max-w-md bg-white/70 rounded-xl shadow p-6">
        <h2 ref={tasksHeading} tabIndex={-1} className="text-xl font-bold mb-2">{t('chooseTasks')}</h2>
        <ul className="flex flex-col gap-2">
          {state.tasks.map((task, idx) => (
      <li key={apiTaskIds[idx] ?? `task-${idx}-${task.text}`} className="flex items-center gap-2">
        <TaskInput
          value={task.text}
          status={task.status}
          index={idx + 1}
          onChange={text =>
            setState(s => {
              const tasks = [...s.tasks];
              tasks[idx] = { ...tasks[idx], text };
              return { ...s, tasks };
            })
          }
          onStatusChange={async (status) => {
            setState(s => {
              const tasks = [...s.tasks];
              tasks[idx] = { ...tasks[idx], status };
              return { ...s, tasks };
            });
            // Persist every status change to the API
            if (user?.id) {
              const taskId = apiTaskIds[idx];
              if (taskId) {
                try {
                  await api.updateTask(taskId, status);
                } catch {
                  // ignore API error; local state already updated
                }
              }
            }
          }}
        />
        <button
          type="button"
          className="flex min-h-11 min-w-11 items-center justify-center rounded p-2 text-gray-600 transition hover:text-red-700"
          onClick={() => deleteTaskAt(idx)}
          aria-label={`${t("deleteTask")}: ${task.text}`}
        >
          <span aria-hidden="true">🗑️</span>
        </button>
      </li>
    ))}
  </ul>
  {state.tasks.length < 3 && (
    // A form so that Enter adds the task.
    <form
      className="mt-3 flex flex-col gap-1"
      onSubmit={e => {
        e.preventDefault();
        addTask();
      }}
    >
      <label htmlFor={newTaskId} className="text-sm font-medium text-gray-800">
        {t("newTaskLabel")}
      </label>
      <div className="flex gap-2">
        <input
          id={newTaskId}
          type="text"
          enterKeyHint="done"
          className="w-full rounded border border-gray-500 px-3 py-2"
          placeholder={t('addTaskPlaceholder')}
          value={state.newTask || ""}
          onChange={e =>
            setState(s => ({ ...s, newTask: e.target.value }))
          }
          maxLength={100}
        />
        <button type="submit" className="shrink-0 rounded bg-blue-200 px-4 py-2 font-semibold text-blue-900 shadow">
          {t('addTaskButton')}
        </button>
      </div>
    </form>
  )}
  <p className="mt-4 text-xs text-gray-700 text-center">
   {t('taskInstructions')}
    </p>
</section>
      <section className="w-full max-w-md bg-white/70 rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-2">{t('mood')}</h2>
        <MoodInput
          value={state.mood}
          onChange={(mood) => {
            setState(s => ({ ...s, mood }));
            if (!user?.id) return;
            if (moodTimer.current) clearTimeout(moodTimer.current);
            pendingMood.current = mood;
            moodTimer.current = setTimeout(() => {
              moodTimer.current = null;
              saveMood(mood);
            }, MOOD_SAVE_DELAY_MS);
          }}
        />
      </section>
<section className="w-full max-w-md bg-white/70 rounded-xl shadow p-6">
  <h2 ref={gratitudeHeading} tabIndex={-1} className="text-xl font-bold mb-2">{t('gratitude')}</h2>
    <p className="mb-2 text-xs text-gray-700 text-left">{t('gratitudeScience')}</p>
  <ul className="flex flex-col gap-2 mb-2">
    {(state.gratitudes || []).map((g, idx) => (
      <li key={apiGratitudeIds[idx] ?? `g-${idx}-${g}`} className="flex items-center gap-2">
        <span>{g}</span>
        <button
          type="button"
          className="flex min-h-11 min-w-11 items-center justify-center rounded p-2 text-gray-600 transition hover:text-red-700"
          onClick={() => deleteGratitudeAt(idx)}
          aria-label={`${t("deleteGratitude")}: ${g}`}
        >
          <span aria-hidden="true">🗑️</span>
        </button>
      </li>
    ))}
  </ul>
  {state.gratitudes.length < 5 && (
    <form
      className="flex flex-col gap-1"
      onSubmit={e => {
        e.preventDefault();
        addGratitude();
      }}
    >
      <label htmlFor={newGratitudeId} className="text-sm font-medium text-gray-800">
        {t("newGratitudeLabel")}
      </label>
      <div className="flex gap-2">
        <input
          id={newGratitudeId}
          type="text"
          enterKeyHint="done"
          className="w-full rounded border border-gray-500 px-3 py-2"
          placeholder={t('addGratitudePlaceholder')}
          value={state.newGratitude}
          onChange={e =>
            setState(s => ({ ...s, newGratitude: e.target.value }))
          }
          maxLength={100}
        />
        <button type="submit" className="shrink-0 rounded bg-yellow-200 px-4 py-2 font-semibold text-yellow-900 shadow">
          {t('addGratitudeButton')}
        </button>
      </div>
    </form>
  )}
</section>

    {!showAnimals ? (
      // Descanso visual: un respiro entre las tarjetas, sin contenido.
      <div aria-hidden="true" className="h-16 w-full" />
    ) : (
    <section className="w-full max-w-md bg-white/70 rounded-xl shadow p-6 flex flex-col items-center gap-3">
      <h2 className="text-lg font-semibold text-fuchsia-700">
        {t("calmMoment")}
      </h2>
      {animalButtons}
      {user && (
      <Link href="/perfil" className="text-sm text-fuchsia-700 underline hover:text-fuchsia-900">
        {t("seeSavedAnimals")}
      </Link>
      )}
    </section>
    )}

    <section className="w-full max-w-md bg-white/70 rounded-xl shadow p-6">
      <h2 className="text-lg font-semibold mb-2 flex items-center gap-2 text-fuchsia-700">
        <span aria-hidden="true">📝</span> {t('todayYouWrote')}
      </h2>
      <ul className="text-base">
        <li>
          <span className="font-medium">{t('tasks')}:</span>{" "}
          {state.tasks.length > 0
            ? state.tasks.map((tk, i) => (
                <span key={i} className={tk.status === "completed" ? "line-through text-gray-600" : ""}>
                  {tk.text}{i < state.tasks.length - 1 ? ", " : ""}
                </span>
              ))
            : <span className="text-gray-600">—</span>}
        </li>
        <li>
          <span className="font-medium">{t('mood')}:</span>{" "}
          {state.mood
            ? <><span aria-hidden="true">{moodEmoji(state.mood)} </span>{t(moodKey(state.mood))}</>
            : <span className="text-gray-600">—</span>}
        </li>
        <li>
          <span className="font-medium">{t('gratitude')}:</span>{" "}
          {state.gratitudes.length > 0
            ? state.gratitudes.map((g, i) => (
                <span key={i}>{g}{i < state.gratitudes.length - 1 ? ", " : ""}</span>
              ))
            : <span className="text-gray-600">—</span>}
        </li>
      </ul>
      {missingFields.length > 0 && (
        <div className="mt-4 text-pink-800 text-sm">
          {t('missingFields', { fields: missingFields.join(", ") })}
        </div>
      )}
    </section>

    {/* Sesión — sign out visible (solo con sesión). */}
    {user && (
    <section className="w-full max-w-md text-center flex flex-col items-center gap-3 bg-white/70 rounded-xl p-4">
      <p className="text-sm text-gray-800">
        {t('welcomeBack')} <span className="font-semibold text-fuchsia-800">{user.email ?? user.id}</span>
      </p>
      <Link
        href="/perfil"
        className="px-5 py-2 rounded-full border border-fuchsia-700 text-fuchsia-700 font-medium bg-white/70 hover:bg-white transition text-sm"
      >
        {t("viewMyProfile")}
      </Link>
      {isAdmin && (
        <Link
          href="/admin"
          className="px-5 py-2 rounded-full border border-violet-700 text-violet-700 font-medium bg-white/70 hover:bg-white transition text-sm"
        >
          <span aria-hidden="true">⚙️ </span>{t("adminNav")}
        </Link>
      )}
      <button
        type="button"
        onClick={handleSignOut}
        className="px-5 py-2 rounded-full bg-blue-700 text-white font-semibold shadow hover:bg-blue-800 transition"
      >
        {t('signOut')}
      </button>
    </section>
    )}

    {/* About link and separator as a gentle footnote */}
    <div className="w-full flex justify-center">
      <div className="mt-4 mb-2 text-center">
        <span className="text-xs text-fuchsia-900 font-medium px-3 py-1 rounded-full bg-white/70">
          {t('aboutPreLink')} <Link href="/about" className="underline hover:text-fuchsia-700 transition rounded text-xs">{t('aboutLink')}</Link>
        </span>
      </div>
    </div>
    </main>
    {/* Bottom bar, always visible. The visible text is the accessible name (no aria-label). */}
<nav aria-label={t("mainNav")} className="safe-bottom fixed bottom-0 left-0 w-full flex justify-around items-center pt-3 bg-white/90 shadow-inner z-50">
  <button
    type="button"
    className="flex min-h-11 flex-col items-center rounded px-2 text-fuchsia-800"
    onClick={() => setShowCommCards(true)}
  >
    <span className="text-2xl" aria-hidden="true">🗣️</span>
    <span className="text-xs">{t('nonVerbalCueCards')}</span>
  </button>
  <button
    type="button"
    className="flex min-h-11 flex-col items-center rounded px-2 text-green-800"
    onClick={() => setShowCompleted(true)}
  >
    <span className="text-2xl" aria-hidden="true">✅</span>
    <span className="text-xs">{t('completed')}</span>
  </button>
  <button
    type="button"
    className="flex min-h-11 flex-col items-center rounded px-2 text-yellow-800"
    onClick={() => setShowGratitudes(true)}
  >
    <span className="text-2xl" aria-hidden="true">🌼</span>
    <span className="text-xs">{t('gratitude')}</span>
  </button>
</nav>
<CommCardsGrid open={showCommCards} onClose={() => setShowCommCards(false)} />
<Dialog open={showCompleted} onClose={() => setShowCompleted(false)} titleId={completedTitleId}>
  <h2 id={completedTitleId} className="text-xl font-bold mb-4 text-green-800">{t('completedTasks')}</h2>
  <ul>
    {[
      ...state.tasks.filter(t => t.status === "completed").map(t => t.text),
      ...deletedCompletedTasks
    ].map((task, idx) => (
      <li key={idx} className="mb-2">{task}</li>
    ))}
  </ul>
  <button
    type="button"
    className="mt-2 px-6 py-2 rounded bg-fuchsia-200 text-fuchsia-900 font-semibold shadow"
    onClick={() => setShowCompleted(false)}
  >
    {t('close')}
  </button>
</Dialog>
<Dialog open={showGratitudes} onClose={() => setShowGratitudes(false)} titleId={gratitudesTitleId}>
  <h2 id={gratitudesTitleId} className="text-xl font-bold mb-4 text-yellow-800">{t('gratitudes')}</h2>
  <ul>
    {(state.gratitudes || []).map((g, idx) => (
      <li key={idx} className="mb-2">{g}</li>
    ))}
  </ul>
  <button
    type="button"
    className="mt-2 px-6 py-2 rounded bg-fuchsia-200 text-fuchsia-900 font-semibold shadow"
    onClick={() => setShowGratitudes(false)}
  >
    {t('close')}
  </button>
</Dialog>
{companionModal}
    </>
  );
}
