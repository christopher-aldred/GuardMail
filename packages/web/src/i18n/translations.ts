import type { LanguageCode } from "./languages";
import { en, type TranslationDict } from "./en";
import { de } from "./de";
import { fr } from "./fr";
import { es } from "./es";
import { it } from "./it";
import { pt } from "./pt";
import { pl } from "./pl";
import { ru } from "./ru";
import { uk } from "./uk";
import { nl } from "./nl";
import { ro } from "./ro";

export type { TranslationDict };

/**
 * All translations keyed by language code. English is the base; every other
 * language overlays on top of it, so missing keys transparently fall back
 * to English.
 *
 * The non-English dicts are cast through `unknown` because they use
 * `as const` (literal string types) that don't structurally overlap with
 * the English literal types — at runtime they're plain string maps.
 */
const rawTranslations: Record<LanguageCode, TranslationDict> = {
  en,
  de: de as unknown as TranslationDict,
  fr: fr as unknown as TranslationDict,
  es: es as unknown as TranslationDict,
  it: it as unknown as TranslationDict,
  pt: pt as unknown as TranslationDict,
  pl: pl as unknown as TranslationDict,
  ru: ru as unknown as TranslationDict,
  uk: uk as unknown as TranslationDict,
  nl: nl as unknown as TranslationDict,
  ro: ro as unknown as TranslationDict,
};

export { en, rawTranslations };
