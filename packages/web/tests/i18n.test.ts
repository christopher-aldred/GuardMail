import { normalizeLanguage, languageFromCountry, LANGUAGES, DEFAULT_LANGUAGE } from "../src/i18n/languages";
import { en } from "../src/i18n/en";
import { de } from "../src/i18n/de";

describe("i18n languages", () => {
  it("exposes 11 languages (English + 10 European)", () => {
    expect(LANGUAGES).toHaveLength(11);
    expect(LANGUAGES.map((l) => l.code).sort()).toEqual(
      ["de", "en", "es", "fr", "it", "nl", "pl", "pt", "ro", "ru", "uk"].sort(),
    );
  });

  it("normalizes 2-letter codes and falls back to English", () => {
    expect(normalizeLanguage("de")).toBe("de");
    expect(normalizeLanguage("DE")).toBe("de");
    expect(normalizeLanguage("de-DE")).toBe("de");
    expect(normalizeLanguage("xx")).toBe(DEFAULT_LANGUAGE);
    expect(normalizeLanguage(null)).toBe(DEFAULT_LANGUAGE);
    expect(normalizeLanguage("")).toBe(DEFAULT_LANGUAGE);
  });

  it("maps country codes to default languages", () => {
    expect(languageFromCountry("DE")).toBe("de");
    expect(languageFromCountry("FR")).toBe("fr");
    expect(languageFromCountry("ES")).toBe("es");
    expect(languageFromCountry("UA")).toBe("uk");
    expect(languageFromCountry("RU")).toBe("ru");
    expect(languageFromCountry("NL")).toBe("nl");
    expect(languageFromCountry("RO")).toBe("ro");
    expect(languageFromCountry("GB")).toBe("en");
    expect(languageFromCountry("US")).toBe("en"); // unmapped -> English
    expect(languageFromCountry(null)).toBe(DEFAULT_LANGUAGE);
  });
});

describe("i18n translation dicts", () => {
  it("English has the expected keys", () => {
    expect(en.nav.login).toBe("Log in");
    expect(en.landing.heroTitle).toBe("AI Guard Mail");
    expect(en.app.inbox).toBe("Inbox");
  });

  it("German translates the expected keys", () => {
    expect(de.nav.login).toBe("Anmelden");
    expect(de.app.inbox).toBe("Posteingang");
    expect(de.brand.name).toBe("AI Guard Mail");
  });

  it("every German top-level key exists in English (no extra sections)", () => {
    const enKeys = Object.keys(en).sort();
    const deKeys = Object.keys(de).sort();
    expect(deKeys).toEqual(enKeys);
  });
});
