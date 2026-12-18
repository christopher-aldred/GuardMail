import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

export interface SettingsSubNavSection {
  /** Anchor id of the section element (must match the wrapped section's `id`). */
  id: string;
  /** i18n key under `settings.nav.*`. */
  labelKey: string;
}

interface Props {
  sections: SettingsSubNavSection[];
}

/**
 * Sticky, horizontally-scrollable section nav for the settings page.
 *
 * - Clicking a pill smooth-scrolls to the section.
 * - An IntersectionObserver highlights the pill for the section currently in
 *   view (scroll-spy), so users always know where they are.
 *
 * Sections are expected to render with `id={section.id}` and a `scroll-mt`
 * utility so the sticky header doesn't overlap them when navigated to.
 */
export function SettingsSubNav({ sections }: Props) {
  const t = useT();
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? "");
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    const headingEls = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);

    if (headingEls.length === 0) return;

    // Reveal the topmost section when landing at the very top of the page.
    const onScroll = () => {
      if (window.scrollY < 80) setActiveId(sections[0]?.id ?? "");
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    observerRef.current = new IntersectionObserver(
      (entries) => {
        // Choose the intersecting entry closest to the top of the viewport.
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      // Trigger when a section's top crosses ~25% from the top of the viewport,
      // accounting for the sticky header.
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 },
    );

    headingEls.forEach((el) => observerRef.current?.observe(el));

    return () => {
      window.removeEventListener("scroll", onScroll);
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, [sections]);

  const handleClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      // Keep the URL hash in sync without an extra jump.
      history.replaceState(null, "", `#${id}`);
    }
  };

  return (
    <nav
      aria-label={t("settings.title")}
      className="sticky top-14 md:top-0 z-20 -mx-4 md:mx-0 px-4 md:px-0 py-2
                 bg-gray-900/80 backdrop-blur supports-[backdrop-filter]:bg-gray-900/70"
    >
      <ul className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {sections.map((s) => {
          const isActive = s.id === activeId;
          return (
            <li key={s.id} className="shrink-0">
              <a
                href={`#${s.id}`}
                onClick={(e) => handleClick(e, s.id)}
                aria-current={isActive ? "true" : undefined}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                  isActive
                    ? "border-blue-500/60 bg-blue-600/20 text-blue-200"
                    : "border-gray-700/60 bg-gray-800/40 text-gray-400 hover:text-gray-200 hover:border-gray-600"
                }`}
              >
                {t(`settings.nav.${s.labelKey}`)}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}