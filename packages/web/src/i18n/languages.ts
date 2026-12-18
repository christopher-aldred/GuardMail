/**
 * Supported languages for the Guard Mail UI.
 *
 * English is the base/source language (the default). The 10 most-spoken
 * European languages are provided as full translations. The list is ordered
 * roughly by number of speakers in Europe.
 */

export type LanguageCode =
  | "en"
  | "de"
  | "fr"
  | "es"
  | "it"
  | "pt"
  | "pl"
  | "ru"
  | "uk"
  | "nl"
  | "ro";

export interface LanguageMeta {
  code: LanguageCode;
  /** English name of the language. */
  name: string;
  /** Endonym — the language's name in itself (shown in the switcher). */
  nativeName: string;
  /** Emoji flag for the switcher UI. */
  flag: string;
}

export const LANGUAGES: LanguageMeta[] = [
  { code: "en", name: "English", nativeName: "English", flag: "🇬🇧" },
  { code: "de", name: "German", nativeName: "Deutsch", flag: "🇩🇪" },
  { code: "fr", name: "French", nativeName: "Français", flag: "🇫🇷" },
  { code: "es", name: "Spanish", nativeName: "Español", flag: "🇪🇸" },
  { code: "it", name: "Italian", nativeName: "Italiano", flag: "🇮🇹" },
  { code: "pt", name: "Portuguese", nativeName: "Português", flag: "🇵🇹" },
  { code: "pl", name: "Polish", nativeName: "Polski", flag: "🇵🇱" },
  { code: "ru", name: "Russian", nativeName: "Русский", flag: "🇷🇺" },
  { code: "uk", name: "Ukrainian", nativeName: "Українська", flag: "🇺🇦" },
  { code: "nl", name: "Dutch", nativeName: "Nederlands", flag: "🇳🇱" },
  { code: "ro", name: "Romanian", nativeName: "Română", flag: "🇷🇴" },
];

export const DEFAULT_LANGUAGE: LanguageCode = "en";

/**
 * Map a 2-letter language code (from the browser or from an IP geolocation
 * lookup) to one of our supported languages. Falls back to English.
 */
export function normalizeLanguage(code: string | null | undefined): LanguageCode {
  if (!code) return DEFAULT_LANGUAGE;
  const c = code.trim().toLowerCase().slice(0, 2);
  return (LANGUAGES.find((l) => l.code === c)?.code as LanguageCode) ?? DEFAULT_LANGUAGE;
}

/** Map an ISO-3166 country code to a default language for IP auto-detection. */
const COUNTRY_TO_LANGUAGE: Record<string, LanguageCode> = {
  // German-speaking
  DE: "de", AT: "de", CH: "de", LI: "de", LU: "de",
  // French-speaking
  FR: "fr", BE: "fr", MC: "fr",
  // Spanish-speaking (Spain; Latin America maps to es too)
  ES: "es",
  // Italian
  IT: "it", SM: "it", VA: "it",
  // Portuguese
  PT: "pt",
  // Polish
  PL: "pl",
  // Russian
  RU: "ru", BY: "ru", KZ: "ru", KG: "ru",
  // Ukrainian
  UA: "uk",
  // Dutch
  NL: "nl",
  // Romanian
  RO: "ro", MD: "ro",
  // English (default for GB/IE and anything unmapped)
  GB: "en", IE: "en", MT: "en", CY: "en",
};

/** Resolve a language from an ISO-3166 alpha-2 country code. */
export function languageFromCountry(country: string | null | undefined): LanguageCode {
  if (!country) return DEFAULT_LANGUAGE;
  return COUNTRY_TO_LANGUAGE[country.trim().toUpperCase()] ?? DEFAULT_LANGUAGE;
}
