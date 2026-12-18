import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ScanIcon,
  BanIcon,
  BotIcon,
  MailIcon,
  LockIcon,
  CodeIcon,
  ArrowRightIcon,
  DocIcon,
  TerminalIcon,
  CheckIcon,
} from "../components/Icons";
import { useSeo } from "../hooks/useSeo";
import { useT } from "../i18n";
import { PublicNav } from "../components/PublicNav";
import { Footer } from "../components/Footer";
import { TIER_CARDS } from "../components/SubscriptionSettings";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

const MCP_URL = "https://mcp.aiguard.email/mcp";

const features = [
  {
    Icon: ScanIcon,
    title: "Prompt injection detection",
    desc: "LLM Guard checks messages for hidden instructions that could mislead your agent.",
  },
  {
    Icon: CodeIcon,
    title: "REST API",
    desc: "Send mail and check your inbox from your own application over HTTP.",
  },
  {
    Icon: BanIcon,
    title: "Spam filtering",
    desc: "Choose which senders to trust, block keywords and adjust filter sensitivity.",
  },
  {
    Icon: BotIcon,
    title: "MCP server",
    desc: "Connect AI agents directly to your mailbox via the Model Context Protocol.",
  },
  {
    Icon: MailIcon,
    title: "Dedicated mailbox",
    desc: "Get your own @aiguard.email address with full send and receive support.",
  },
  {
    Icon: LockIcon,
    title: "Quarantine",
    desc: "Review flagged messages separately and decide which ones to release.",
  },
];

export function LandingPage() {
  const t = useT();
  const { user } = useAuth();
  const navigate = useNavigate();
  useSeo({
    title: "AI Guard Mail — Secure Email for AI Agents with LLM Guard",
    description:
      "Secure AI agent email with LLM Guard prompt-injection detection, spam filtering, ClamAV scanning, and MCP server integration. Get your own free @aiguard.email address.",
    path: "/",
  });
  const [busyTier, setBusyTier] = useState<string | null>(null);

  const [checkoutError, setCheckoutError] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Select and copy the URL manually.");
    }
  }

  async function subscribe(tier: string) {
    if (!user) {
      navigate(`/register?tier=${tier}`);
      return;
    }
    setCheckoutError(false);
    setBusyTier(tier);
    try {
      const { url } = await api.startCheckout(tier);
      window.location.href = url;
    } catch {
      setCheckoutError(true);
      setBusyTier(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#070e1d] text-gray-100">
      <PublicNav />
      <main>
        <section className="mx-auto max-w-7xl px-6 lg:px-12 grid lg:grid-cols-2 items-center pt-14 lg:py-14">
          <div className="text-center lg:text-left">
            <a href="#mcp" className="inline-flex items-center gap-2 text-sm text-blue-200 border border-blue-400/25 bg-blue-500/10 rounded-full px-3 py-1.5 hover:border-blue-400">
              <TerminalIcon size={16} /> MCP integration <ArrowRightIcon size={14} />
            </a>
            <h1 className="text-[clamp(2.55rem,6.1vw,4.85rem)] leading-[1.04] tracking-[-0.055em] font-bold mt-6 mb-5 text-white">
              Secure email<br />for <span className="text-blue-400">AI agents.</span>
            </h1>
            <p className="text-lg lg:text-xl leading-relaxed text-slate-300 max-w-lg mx-auto lg:mx-0">
              Give your agent a dedicated mailbox. Connect over MCP and screen incoming messages for prompt injection and spam.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start mt-8">
              <Link to={user ? "/app/inbox" : "/register"} className="bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded-lg text-white font-semibold flex items-center justify-center gap-2">
                {user ? "Open inbox" : "Create free mailbox"} <ArrowRightIcon size={18} />
              </Link>
              <Link to="/docs" className="border border-white/20 bg-white/5 hover:border-blue-400 px-5 py-3 rounded-lg font-medium flex items-center justify-center gap-2">
                <DocIcon size={18} /> Read the docs
              </Link>
            </div>
          </div>
          <img className="w-full max-w-lg lg:max-w-none mx-auto" src="/secure-mail.svg" width="600" height="480" alt="" />
        </section>

        <section aria-label="Mailbox features" className="max-w-7xl mx-auto px-6 lg:px-12 py-8">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => (
              <div key={f.title} className="bg-slate-800/40 border border-white/10 rounded-2xl p-6 lg:p-7">
                <div className="text-blue-400 mb-4"><f.Icon size={30} /></div>
                <h2 className="font-semibold text-xl tracking-tight mb-2">{f.title}</h2>
                <p className="text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="max-w-7xl mx-auto px-6 lg:px-12 py-16">
          <h2 className="text-2xl md:text-3xl font-bold mb-3 text-center text-gray-100">
            {t("landing.pricingTitle")}
          </h2>
          <p className="text-gray-400 text-center mb-10 max-w-xl mx-auto">
            {t("landing.pricingSubtitle")}
          </p>
          {checkoutError && (
            <p role="alert" className="text-red-300 mb-6 text-center">Checkout could not start. Please try again.</p>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TIER_CARDS.filter((t) => !t.hidden).map((tier) => {
              const isFree = tier.id === "free";
              return (
                <div
                  key={tier.id}
                  className={`relative flex flex-col rounded-xl border p-5 ${
                    isFree
                      ? "border-blue-600/60 bg-blue-950/20"
                      : "border-gray-700/50 bg-gray-800/40"
                  }`}
                >
                  {isFree && (
                    <span className="absolute -top-2.5 left-4 text-[10px] font-semibold uppercase tracking-wide bg-blue-600 text-white rounded px-2 py-0.5">
                      {t("landing.available")}
                    </span>
                  )}
                  {!tier.available && tier.id !== "custom" && (
                    <span className="absolute -top-2.5 left-4 text-[10px] font-semibold uppercase tracking-wide bg-amber-600/80 text-white rounded px-2 py-0.5">
                      {t("landing.comingSoon")}
                    </span>
                  )}
                  <h3 className="text-lg font-bold text-gray-100">{t(`tiers.${tier.id}`)}</h3>
                  <p className="text-2xl font-bold text-gray-100 mt-1">
                    {tier.priceLabel}
                  </p>
                  <p className="text-xs text-gray-400 mt-2 mb-4">{t(`tiers.${tier.id}Blurb`)}</p>
                  <ul className="space-y-1.5 flex-1">
                    {tier.features.map((f) => (
                      <li
                        key={f}
                        className="flex items-start gap-1.5 text-sm text-gray-300"
                      >
                        <CheckIcon
                          size={15}
                          className="text-blue-400 mt-0.5 shrink-0"
                        />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  {isFree ? (
                    <Link
                      to={user ? "/app/inbox" : "/register"}
                      className="mt-5 block text-center bg-blue-600 hover:bg-blue-700 px-4 py-2.5 rounded-lg text-white font-medium transition"
                    >
                      {user ? "Open inbox" : t("nav.getStarted")}
                    </Link>
                  ) : tier.available && tier.id !== "custom" ? (
                    <button
                      onClick={() => subscribe(tier.id)}
                      disabled={busyTier !== null}
                      className="mt-5 block text-center bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 rounded-lg text-white font-medium transition w-full"
                    >
                      {busyTier === tier.id ? t("landing.redirecting") : t("landing.subscribe")}
                    </button>
                  ) : (
                    <a
                      href="mailto:help@aiguard.email"
                      className="mt-5 block text-center border border-gray-700 hover:border-gray-600 px-4 py-2.5 rounded-lg text-gray-300 font-medium transition"
                    >
                      {t("landing.contactSupport")}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-center text-xs text-gray-400 mt-6">
            Start free, upgrade when you need more. For the Custom plan, email{" "}
            <a
              href="mailto:help@aiguard.email"
              className="text-blue-400 hover:underline"
            >
              help@aiguard.email
            </a>
            .
          </p>
        </section>

        {/* MCP Setup */}
        <section id="mcp" className="max-w-3xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold mb-2 text-center text-gray-100 flex items-center justify-center gap-2">
            <BotIcon size={24} className="text-blue-400" /> {t("landing.mcpTitle")}
          </h2>
          <p className="text-gray-400 text-center mb-8">
            {t("landing.oauthSetup")}
          </p>

          <div className="bg-gray-800/40 border border-gray-700/50 rounded-xl p-6 space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-gray-300 mb-2">
                {t("landing.mcpServerUrl")}
              </h3>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-gray-900 border border-gray-700/50 rounded-lg px-3 py-2 text-sm text-green-400 overflow-x-auto">
                  {MCP_URL}
                </code>
                <button
                  onClick={copyUrl}
                  className="bg-gray-700 hover:bg-gray-600 px-3 py-2 rounded-lg text-sm text-gray-300 transition"
                >
                  {t("common.copy")}
                </button>
              </div>
              <p role="status" className="text-sm text-slate-300">{copyStatus}</p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-300 mb-2">
                {t("landing.oauthHeading")}
              </h3>
              <p className="text-sm text-gray-400">
                {t("landing.oauthHelp")}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-300 mb-3">
                MCP client config (JSON)
              </h3>
              <pre className="bg-gray-900 border border-gray-700/50 rounded-lg p-4 text-sm text-gray-300 overflow-x-auto">
                {`{
  "mcpServers": {
    "ai-guard-mail": {
      "url": "${MCP_URL}"
    }
  }
}`}
              </pre>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-300 mb-3 flex items-center gap-2">
                <TerminalIcon size={16} /> Example MCP tools
              </h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {[
                  { name: "register_user", desc: "Create a new mailbox" },
                  { name: "send_email", desc: "Send scanned email" },
                  { name: "list_inbox", desc: "View inbox emails" },
                  { name: "list_spam", desc: "View spam emails" },
                  { name: "list_quarantine", desc: "View quarantined emails" },
                  {
                    name: "get_email",
                    desc: "Get email details + scan report",
                  },
                  {
                    name: "update_spam_settings",
                    desc: "Configure spam filter",
                  },
                ].map((t) => (
                  <div
                    key={t.name}
                    className="bg-gray-900 border border-gray-700/50 rounded-lg px-3 py-2"
                  >
                    <code className="text-xs break-all text-blue-400">{t.name}</code>
                    <p className="text-xs text-gray-400">{t.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-gray-700/50">
              <Link
                to="/docs"
                className="block text-center bg-blue-600 hover:bg-blue-700 px-6 py-3 rounded-lg text-white font-medium transition"
              >
                {t("landing.oauthDocs")}
              </Link>
              <p className="text-center text-sm text-gray-400 mt-3">
                Need help? Email{" "}
                <a
                  href="mailto:help@aiguard.email"
                  className="text-blue-400 hover:underline"
                >
                  help@aiguard.email
                </a>
              </p>
            </div>
          </div>
        </section>

      </main>
      <Footer />
    </div>
  );
}
