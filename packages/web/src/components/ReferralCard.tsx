import { useEffect, useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";
import { CheckIcon } from "./Icons";

interface ReferralInfo {
  referralCode: string | null;
  referralLink: string;
  referralsTotal: number;
  referralsVerified: number;
  referralHobbyUntil: string | null;
  referralHobbyActive: boolean;
  rewardDays: number;
  maxAccountsPerIp: number;
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ReferralCard() {
  const t = useT();
  const [info, setInfo] = useState<ReferralInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .getReferral()
      .then(setInfo)
      .catch((e) =>
        setError(e instanceof Error ? e.message : t("referral.failedToLoad")),
      );
  }, [t]);

  const copy = async () => {
    if (!info?.referralLink) return;
    try {
      await navigator.clipboard.writeText(info.referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard may be unavailable */
    }
  };

  if (error) {
    return (
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
        <h2 className="text-base font-semibold text-gray-100 mb-2">
          {t("referral.title")}
        </h2>
        <p className="text-sm text-red-400">{error}</p>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5">
        <h2 className="text-base font-semibold text-gray-100 mb-2">
          {t("referral.title")}
        </h2>
        <p className="text-sm text-gray-400">{t("common.loading")}</p>
      </div>
    );
  }

  const until = formatDate(info.referralHobbyUntil);

  return (
    <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-100">
          {t("referral.title")}
        </h2>
        {info.referralHobbyActive && until && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-800/50 text-emerald-300">
            {t("referral.hobbyActiveUntil", { until })}
          </span>
        )}
      </div>

      <p className="text-sm text-gray-400">{t("referral.description")}</p>

      <div className="rounded-lg border border-gray-700/50 bg-gray-900/40 p-3 space-y-2">
        <label className="block text-xs text-gray-500">
          {t("referral.yourLink")}
        </label>
        <div className="flex items-center gap-2">
          <input
            readOnly
            value={info.referralLink}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono"
          />
          <button
            onClick={copy}
            className="shrink-0 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-3 py-2 transition"
          >
            {copied ? t("common.copied") : t("common.copy")}
          </button>
        </div>
        {info.referralCode && (
          <p className="text-xs text-gray-500">
            {t("referral.code")}{" "}
            <code className="text-gray-300 font-mono">{info.referralCode}</code>
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-gray-700/50 bg-gray-900/40 p-3">
          <div className="text-2xl font-bold text-gray-100">
            {info.referralsTotal}
          </div>
          <div className="text-xs text-gray-500">{t("referral.signups")}</div>
        </div>
        <div className="rounded-lg border border-gray-700/50 bg-gray-900/40 p-3">
          <div className="text-2xl font-bold text-emerald-400 flex items-center gap-1">
            <CheckIcon size={18} className="text-emerald-400" />
            {info.referralsVerified}
          </div>
          <div className="text-xs text-gray-500">{t("referral.verified")}</div>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        {t("referral.rewardLine", {
          days: info.rewardDays,
          months: Math.max(1, Math.round(info.rewardDays / 30)),
        })}
      </p>
      <p className="text-xs text-gray-600">
        {t("referral.abuseNote", { max: info.maxAccountsPerIp })}
      </p>
    </div>
  );
}