import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  languageFromCountry,
  normalizeLanguage,
  type LanguageCode,
  type LanguageMeta,
} from "./languages";
import { en, rawTranslations, type TranslationDict } from "./translations";

const STORAGE_KEY = "guardmail.lang";
const DETECTED_KEY = "guardmail.langDetected";

interface I18nContextValue {
  /** Current language code. */
  lang: LanguageCode;
  /** Metadata for the current language. */
  meta: LanguageMeta;
  /** List of all supported languages (for the switcher). */
  languages: LanguageMeta[];
  /** Translation function. Dot-path keys, e.g. t("nav.login"). */
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** Switch language and persist the choice. */
  setLang: (lang: LanguageCode) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/** Merge a language dict over the English base so missing keys fall back. */
function resolveDict(lang: LanguageCode): TranslationDict {
  if (lang === DEFAULT_LANGUAGE) return en;
  return deepMerge(en, rawTranslations[lang] ?? {}) as TranslationDict;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Recursively merge `override` over `base`, returning a new object. */
function deepMerge<T>(base: T, override: unknown): T {
  if (!isObject(base) || !isObject(override)) {
    return (override === undefined ? base : override) as T;
  }
  const out: Record<string, unknown> = { ...base };
  for (const key of Object.keys(override)) {
    out[key] = deepMerge((base as Record<string, unknown>)[key], override[key]);
  }
  return out as T;
}

/** Look up a dot-path key in a nested dict, returning the English key on miss. */
function lookup(dict: TranslationDict, key: string): string {
  const parts = key.split(".");
  let cur: unknown = dict;
  for (const p of parts) {
    if (isObject(cur) && p in cur) {
      cur = cur[p];
    } else {
      return key;
    }
  }
  return typeof cur === "string" ? cur : key;
}

/** Replace {placeholder} tokens with values from `vars`. */
function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    name in vars ? String(vars[name]) : `{${name}}`,
  );
}

function readStoredLang(): LanguageCode | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v) return normalizeLanguage(v);
  } catch {
    /* localStorage unavailable */
  }
  return null;
}

function writeStoredLang(lang: LanguageCode) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
}

function readDetectedLang(): LanguageCode | null {
  try {
    const v = localStorage.getItem(DETECTED_KEY);
    if (v) return normalizeLanguage(v);
  } catch {
    /* ignore */
  }
  return null;
}

function writeDetectedLang(lang: LanguageCode) {
  try {
    localStorage.setItem(DETECTED_KEY, lang);
  } catch {
    /* ignore */
  }
}

/**
 * Detect the visitor's language from their IP geolocation. Uses a free,
 * HTTPS-compatible endpoint and falls back to the browser language.
 * Runs at most once per browser (the result is cached).
 */
async function detectLanguageFromIp(): Promise<LanguageCode> {
  // 1) Try a couple of free HTTPS geolocation endpoints.
  const endpoints = [
    "https://ipapi.co/json/",
    "https://ipwho.is/",
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) continue;
      const data = await res.json();
      const country =
        data?.country_code ?? data?.countryCode ?? data?.country ?? null;
      if (country) return languageFromCountry(String(country));
    } catch {
      /* network/CORS — try the next endpoint */
    }
  }
  // 2) Fall back to the browser's preferred language.
  if (typeof navigator !== "undefined" && navigator.languages?.length) {
    return normalizeLanguage(navigator.languages[0]);
  }
  return DEFAULT_LANGUAGE;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // Start from a stored preference or the cached detection, else English
  // until detection resolves.
  const [lang, setLangState] = useState<LanguageCode>(
    () => readStoredLang() ?? readDetectedLang() ?? DEFAULT_LANGUAGE,
  );

  // Auto-detect on first visit (no stored manual choice, no cached detection).
  useEffect(() => {
    if (readStoredLang()) return; // user has explicitly chosen — respect it
    if (readDetectedLang()) return; // already detected before
    let cancelled = false;
    detectLanguageFromIp().then((detected) => {
      if (cancelled) return;
      writeDetectedLang(detected);
      setLangState(detected);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep <html lang> in sync for accessibility / SEO.
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((next: LanguageCode) => {
    setLangState(next);
    writeStoredLang(next);
  }, []);

  const dict = useMemo(() => resolveDict(lang), [lang]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) =>
      interpolate(lookup(dict, key), vars),
    [dict],
  );

  const meta = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0],
    [lang],
  );

  const value: I18nContextValue = {
    lang,
    meta,
    languages: LANGUAGES,
    t,
    setLang,
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Hook to access the i18n context. Must be used within an I18nProvider. */
export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}

/** Convenience hook returning just the translation function. */
export function useT() {
  return useI18n().t;
}
