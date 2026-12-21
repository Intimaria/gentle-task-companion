'use client'
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../../hooks/useAuth";
import { api } from "../../lib/api";
import { useTranslation, usePageTitle } from "../../lib/i18n";
import { useAnnouncer } from "../../components/Announcer";
import { moodEmoji, moodKey } from "../../lib/moods";
import type { Dashboard } from "../../types/api";
import type { CatFavorite } from "../../lib/api";
import { catImageUrl } from "../../lib/catFavorites";

type ProfileData = {
  moods: Dashboard["moods"];
  doneTasks: Dashboard["tasks"]["done"];
  gratitudes: Dashboard["gratitudes"];
  streakDays: number;
};

function insertAt<T>(list: T[], idx: number, item: T): T[] {
  const copy = [...list];
  copy.splice(Math.min(idx, copy.length), 0, item);
  return copy;
}

export default function PerfilPage() {
  const { t, htmlLang } = useTranslation();
  usePageTitle("myProfile");
  const { offerUndo } = useAnnouncer();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { user, loading } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<ProfileData | null>(null);
  const [saved, setSaved] = useState<{ id: string; species: string; savedAt: string; url: string }[]>([]);
  const [cats, setCats] = useState<CatFavorite[]>([]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user?.id) return;
    api.getDashboard().then((dashboard) => {
      setData({
        moods: dashboard.moods,
        doneTasks: dashboard.tasks.done,
        gratitudes: dashboard.gratitudes,
        streakDays: dashboard.stats.streakDays,
      });
    }).catch(() => {
      setData(null);
    });
    api.getSaved().then(r => setSaved(r.saved)).catch(() => {});
    api.listCatFavorites().then(r => setCats(r.favorites)).catch(() => {});
  }, [user]);

  if (loading) {
    return (
      <main className="flex flex-col min-h-dvh items-center justify-center gap-8 p-4 pb-24">
        <p role="status" className="text-gray-800">{t("loading")}</p>
      </main>
    );
  }

  if (!user) return null;

  // Same pattern as the home page: remove now, delete for real after 8 s unless undone.
  function removeWithUndo<K extends "moods" | "doneTasks" | "gratitudes">(
    key: K,
    idx: number,
    message: string,
    del: () => Promise<void>
  ) {
    if (!data) return;
    const item = data[key][idx];
    setData(d => d && ({ ...d, [key]: (d[key] as unknown[]).filter((_, i) => i !== idx) }));
    offerUndo({
      message,
      commit: async () => {
        try { await del(); } catch { /* ignore; removed locally anyway */ }
      },
      undo: () => setData(d => d && ({ ...d, [key]: insertAt(d[key] as unknown[], idx, item) })),
      focusAfter: () => headingRef.current,
    });
  }

  // Gatitos guardados: mismo patrón de borrar con "Deshacer".
  function removeCat(idx: number) {
    const cat = cats[idx];
    setCats(list => list.filter((_, i) => i !== idx));
    offerUndo({
      message: t("catRemoved"),
      commit: async () => {
        try { await api.deleteCatFavorite(cat.id); } catch { /* ignore; removed locally anyway */ }
      },
      undo: () => setCats(list => insertAt(list, idx, cat)),
      focusAfter: () => headingRef.current,
    });
  }

  const formatDay = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? iso.slice(0, 10)
      : d.toLocaleDateString(htmlLang, { weekday: "long", day: "numeric", month: "long" });
  };

  const isEmpty =
    !data ||
    (data.moods.length === 0 && data.doneTasks.length === 0 && data.gratitudes.length === 0);

  return (
    <main className="flex flex-col min-h-dvh items-center justify-center gap-8 p-4 pt-24 pb-24">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="inline-block rounded-full bg-white/70 px-3 py-1 text-fuchsia-900 hover:bg-white transition text-sm font-medium"
        >
          <span aria-hidden="true">← </span>{t("backToHome")}
        </Link>
      </div>

      <section className="w-full max-w-md bg-white/70 rounded-xl shadow p-6">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold mb-4 text-fuchsia-800">
          {t("myProfile")}
        </h1>

        {data && data.streakDays > 0 && (
          <p className="text-fuchsia-800 font-semibold mb-4">
            <span aria-hidden="true">💛 </span>{data.streakDays} {t("selfCareDays")}
          </p>
        )}

        <div className="mb-4">
          <h2 className="text-lg font-semibold mb-3 text-fuchsia-700">{t("myAnimals")}</h2>
          {saved.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {saved.map((a) => (
                <img key={a.id} src={a.url} alt={t(`animalAlt_${a.species}`)} className="w-full h-24 object-cover rounded-lg" />
              ))}
            </div>
          ) : (
            <p className="text-gray-700 text-sm">
              {t("noSavedAnimals")}
            </p>
          )}
        </div>

        <div className="mb-4">
          <h2 className="text-lg font-semibold mb-3 text-fuchsia-700">{t("myCats")}</h2>
          {cats.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3">
              {cats.map((c, i) => {
                const alt = c.phrase ? t("catAltPhrase", { phrase: c.phrase }) : t("catAlt");
                return (
                  <li key={c.id} className="relative">
                    <img src={catImageUrl(c.catId, c.phrase ?? "")} alt={alt} loading="lazy" className="aspect-square w-full rounded-lg object-cover bg-orange-100" />
                    <button
                      type="button"
                      aria-label={`${t("catRemove")}: ${alt}`}
                      className="absolute right-1 top-1 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:text-red-700"
                      onClick={() => removeCat(i)}
                    ><span aria-hidden="true">🗑️</span></button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-gray-700 text-sm">{t("noSavedCats")}</p>
          )}
        </div>

        {isEmpty ? (
          <p className="text-gray-700">{t("noEntriesYet")}</p>
        ) : (
          <>
            {data && data.moods.length > 0 && (
              <div className="w-full mb-6">
                <h2 className="font-medium text-gray-700 mb-2">
                  {t("mood")}{t("moodOverTime")}
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {data.moods.map((m, i) => (
                    <li key={m.createdAt} className="text-xs bg-blue-50 rounded px-2 py-1 flex items-center gap-1">
                      <span aria-hidden="true">{moodEmoji(m.mood)}</span> {t(moodKey(m.mood))} <span className="text-gray-700">{formatDay(m.createdAt)}</span>
                      <button
                        type="button"
                        aria-label={`${t("deleteMood")}: ${t(moodKey(m.mood))}, ${formatDay(m.createdAt)}`}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded text-gray-600 hover:text-red-700 transition"
                        onClick={() => removeWithUndo("moods", i, t("moodDeleted"), () => api.deleteMood(m.createdAt))}
                      ><span aria-hidden="true">🗑️</span></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data && data.doneTasks.length > 0 && (
              <div className="w-full mb-6">
                <h2 className="font-medium text-gray-700 mb-2">{t("completedTasks")}</h2>
                <ul>
                  {data.doneTasks.map((task, i) => (
                    <li key={task.id} className="mb-1 text-sm flex items-center gap-1">
                      <span className="line-through text-gray-700">{task.text}</span>
                      <button
                        type="button"
                        aria-label={`${t("deleteTask")}: ${task.text}`}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded text-gray-600 hover:text-red-700 transition"
                        onClick={() => removeWithUndo("doneTasks", i, t("taskDeleted"), () => api.deleteTask(task.id))}
                      ><span aria-hidden="true">🗑️</span></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data && data.gratitudes.length > 0 && (
              <div className="w-full mb-2">
                <h2 className="font-medium text-gray-700 mb-2">{t("gratitudes")}</h2>
                <ul>
                  {data.gratitudes.map((g, i) => (
                    <li key={g.createdAt} className="mb-1 text-sm flex items-center gap-1">
                      {g.text}
                      <button
                        type="button"
                        aria-label={`${t("deleteGratitude")}: ${g.text}`}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded text-gray-600 hover:text-red-700 transition"
                        onClick={() => removeWithUndo("gratitudes", i, t("gratitudeDeleted"), () => api.deleteGratitude(g.createdAt))}
                      ><span aria-hidden="true">🗑️</span></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
