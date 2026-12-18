import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { LanguageMeta } from "../i18n";

interface Props {
  /** Visual variant. "light" for dark backgrounds (nav/sidebar), "ghost" for the footer. */
  variant?: "light" | "ghost";
  /** Optional className for the trigger wrapper. */
  className?: string;
}

/**
 * Dropdown language switcher. Renders the current language's flag + endonym
 * and lets the user pick any supported language. Persists the choice and
 * updates the active language immediately.
 */
export function LanguageSwitcher({ variant = "light", className = "" }: Props) {
  const { lang, meta, languages, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const triggerBase =
    variant === "light"
      ? "border-gray-700/60 bg-gray-800/50 text-gray-200 hover:bg-gray-700/60"
      : "border-transparent text-gray-400 hover:text-white";
  const menuBase =
    variant === "light"
      ? "bg-gray-800 border-gray-700/60"
      : "bg-gray-800 border-gray-700/60";

  return (
    <div className={`relative ${className}`} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={meta.nativeName}
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition ${triggerBase}`}
      >
        <span className="text-base leading-none">{meta.flag}</span>
        <span className="hidden sm:inline">{meta.nativeName}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          className={`absolute right-0 mt-2 w-48 rounded-lg border shadow-xl z-50 overflow-hidden ${menuBase}`}
        >
          {languages.map((l: LanguageMeta) => {
            const active = l.code === lang;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setLang(l.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-sm transition ${
                    active
                      ? "bg-blue-600/20 text-blue-300"
                      : "text-gray-200 hover:bg-gray-700/60"
                  }`}
                >
                  <span className="text-base leading-none">{l.flag}</span>
                  <span className="flex-1 text-left">{l.nativeName}</span>
                  {active && (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
