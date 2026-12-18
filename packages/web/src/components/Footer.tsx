import { Link } from "react-router-dom";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useT } from "../i18n";

/**
 * Shared public-site footer.
 *
 * Used on every non-logged-in page so the footer is consistent. Includes
 * a "Contact" link to the contact page (kept in the footer, not the nav
 * bar, per the site layout) alongside the tagline.
 */
export function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-gray-800/60 px-6 py-8 text-center text-sm text-gray-500">
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6">
        <p>{t("brand.tagline")}</p>
        <Link
          to="/contact"
          className="text-gray-400 hover:text-white transition underline-offset-4 hover:underline"
        >
          {t("footer.contact")}
        </Link>
        <Link
          to="/privacy"
          className="text-gray-400 hover:text-white transition underline-offset-4 hover:underline"
        >
          {t("footer.privacy")}
        </Link>
        <Link
          to="/terms"
          className="text-gray-400 hover:text-white transition underline-offset-4 hover:underline"
        >
          {t("footer.terms")}
        </Link>
        <Link
          to="https://smithery.ai/servers/aldred/guard-mail"
          className="text-gray-400 hover:text-white transition underline-offset-4 hover:underline"
        >
          {t("footer.smithery")}
        </Link>
      </div>
      <div className="mt-5 flex justify-center">
        <LanguageSwitcher variant="ghost" />
      </div>
    </footer>
  );
}
