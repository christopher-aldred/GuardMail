import { Link, useLocation } from "react-router-dom";
import { useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { ShieldIcon } from "./Icons";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useT } from "../i18n";

export function PublicNav() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = useT();
  const toggle = useRef<HTMLButtonElement>(null);
  const { user } = useAuth();
  const { pathname } = useLocation();
  const links = [
    ...(pathname === "/" ? [["#pricing", "Pricing"]] : []),
    ["/docs", t("nav.docs")],
    ["/docs/send-receive-ai-agent", t("nav.guides")],
    ["/docs/prompt-injection-dangers", t("nav.security")],
  ];

  return (
    <nav
      aria-label="Main"
      className="relative z-30 border-b border-white/10 bg-slate-950/30"
      onKeyDown={(e) => {
        if (e.key === "Escape" && mobileOpen) {
          setMobileOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setMobileOpen(false);
      }}
    >
      <div className="mx-auto max-w-7xl flex items-center justify-between px-6 lg:px-12 py-5">
        <Link to="/" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
          <ShieldIcon size={30} className="text-blue-400" />
          <span className="text-xl font-bold tracking-tight">{t("brand.name")}</span>
        </Link>
        <button
          ref={toggle}
          type="button"
          className="md:hidden p-2 rounded-lg hover:bg-gray-800"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={t("nav.toggleMenu")}
          aria-expanded={mobileOpen}
          aria-controls="public-links"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path d={mobileOpen ? "M6 18L18 6M6 6l12 12" : "M3 12h18M3 6h18M3 18h18"} />
          </svg>
        </button>
        <div
          id="public-links"
          className={`${mobileOpen ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-5 p-6 bg-slate-950 md:static md:flex md:flex-row md:bg-transparent md:p-0 md:items-center md:gap-6 lg:gap-9 text-sm font-medium text-slate-300`}
        >
          <LanguageSwitcher />
          {links.map(([url, title]) => url.startsWith("#") ? (
            <a key={url} href={url} onClick={() => setMobileOpen(false)} className="hover:text-white">{title}</a>
          ) : (
            <Link key={url} to={url} onClick={() => setMobileOpen(false)} className="hover:text-white">{title}</Link>
          ))}
          {!user && <Link to="/login" className="hover:text-white md:border-l md:border-white/20 md:pl-6 lg:pl-9">{t("nav.login")}</Link>}
          <Link to={user ? "/app/inbox" : "/register"} className="bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-lg text-white text-center">
            {user ? "Open inbox" : t("nav.getStarted")}
          </Link>
        </div>
      </div>
    </nav>
  );
}
