'use client'
/*
 * i18n: one translation provider for the whole app.
 *
 * How the language is chosen (no IP geolocation, only the browser):
 *   1. Read navigator.languages (for example ["es-AR", "es", "en"]).
 *   2. For each preference, in order: exact match in LOCALES ("es-ES"),
 *      then its base language ("es"). The first hit wins.
 *   3. If nothing matches, "en".
 *
 * How a key is looked up: resolved locale, then its base, then "en".
 * Example for "es-ES": es-ES/common.json -> es/common.json -> en/common.json.
 * So a regional file only needs the keys that differ from its base.
 *
 * How to add a locale (for example Brazilian Portuguese):
 *   1. Create public/locales/pt-BR/common.json (and pt/common.json if you want a base).
 *   2. Add one line per file to LOCALES below. Nothing else changes.
 *
 * The JSON files are bundled (imported), not fetched, so the first render already
 * has real text instead of raw keys, and it works offline.
 */
import React, { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "../../public/locales/en/common.json";
import es from "../../public/locales/es/common.json";
import esES from "../../public/locales/es-ES/common.json";

type Dict = Record<string, string>;

// The only list to edit when adding a locale.
const LOCALES: Record<string, Dict> = {
  en,
  es,
  "es-ES": esES,
};

export const DEFAULT_LOCALE = "en";
export const APP_NAME = "Gentle Task Companion";

/** Normalizes "es-ar" / "es_AR" to "es-AR". */
function canonical(tag: string): string {
  try {
    return Intl.getCanonicalLocales(tag.replace(/_/g, "-"))[0] ?? tag;
  } catch {
    return tag;
  }
}

function baseOf(tag: string): string {
  return tag.split("-")[0].toLowerCase();
}

export type Resolution = {
  /** Locale whose dictionaries are used ("es", "es-ES", "en"...). */
  locale: string;
  /**
   * Value for <html lang>. When the browser asked for a regional variant we do not
   * ship (es-AR, es-MX), we keep the browser tag: the content is that language, and
   * screen readers pick the voice the person already has for their region.
   */
  htmlLang: string;
};

export function resolveLocale(preferences: readonly string[]): Resolution {
  for (const raw of preferences) {
    if (!raw) continue;
    const tag = canonical(raw);
    if (LOCALES[tag]) return { locale: tag, htmlLang: tag };
    const base = baseOf(tag);
    if (LOCALES[base]) return { locale: base, htmlLang: tag };
  }
  return { locale: DEFAULT_LOCALE, htmlLang: DEFAULT_LOCALE };
}

/** Fallback chain for a locale: "es-ES" -> ["es-ES", "es", "en"]. */
function chainFor(locale: string): string[] {
  const chain = [locale];
  const base = baseOf(locale);
  if (base !== locale && LOCALES[base]) chain.push(base);
  if (!chain.includes(DEFAULT_LOCALE)) chain.push(DEFAULT_LOCALE);
  return chain;
}

function mergedDict(locale: string): Dict {
  // Later entries override earlier ones, so reverse the chain (en first).
  return Object.assign({}, ...chainFor(locale).reverse().map((l) => LOCALES[l] ?? {}));
}

type TFunction = (key: string, vars?: Record<string, string | number>) => string;

type I18nContextValue = {
  t: TFunction;
  locale: string;
  htmlLang: string;
  /** Kept for compatibility with the old hook. Always true: dictionaries are bundled. */
  ready: boolean;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function makeT(dict: Dict): TFunction {
  return (key, vars) => {
    let str = dict[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.split(`{${k}}`).join(String(v));
      }
    }
    return str;
  };
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // The static export is rendered at build time with DEFAULT_LOCALE. The browser's
  // preference is applied right after hydration (same first render on both sides).
  const [res, setRes] = useState<Resolution>({ locale: DEFAULT_LOCALE, htmlLang: DEFAULT_LOCALE });

  useEffect(() => {
    const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
    setRes(resolveLocale(prefs));
  }, []);

  useEffect(() => {
    document.documentElement.lang = res.htmlLang;
  }, [res.htmlLang]);

  const t = useMemo(() => makeT(mergedDict(res.locale)), [res.locale]);
  const value = useMemo(
    () => ({ t, locale: res.locale, htmlLang: res.htmlLang, ready: true }),
    [t, res.locale, res.htmlLang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useTranslation must be used within I18nProvider");
  return ctx;
}

/** Sets document.title as "<page> · Gentle Task Companion", in the active language. */
export function usePageTitle(key: string | null) {
  const { t } = useTranslation();
  const title = key ? `${t(key)} · ${APP_NAME}` : APP_NAME;
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** Audio file for the recorded safe message: Spanish for any es* locale. */
export function safeMessageAudioFor(locale: string): string {
  return baseOf(locale) === "es" ? "safe-message-es.mp3" : "safe-message.mp3";
}
