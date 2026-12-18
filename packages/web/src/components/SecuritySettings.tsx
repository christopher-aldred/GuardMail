import { useEffect, useState } from 'react';
import { api } from '../api';
import { useT } from '../i18n';
import { ShieldIcon } from './Icons';

/**
 * Security settings — per-user outbound LLM Guard toggle.
 *
 * When disabled, outbound (sent) emails skip the LLM Guard prompt-injection
 * / toxicity scan. Inbound scanning is always on regardless of this setting,
 * so incoming mail is still checked before it reaches the inbox.
 */
export function SecuritySettings() {
  const t = useT();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSecuritySettings()
      .then((s) => setEnabled(s.llmGuardOutboundEnabled))
      .catch((e) => setError(e instanceof Error ? e.message : t('common.failedToLoad')));
  }, []);

  if (enabled === null) {
    return <p className="text-gray-500">{t('common.loading')}</p>;
  }

  const save = async () => {
    setError(null);
    setSaved(false);
    try {
      const res = await api.updateSecuritySettings({ llmGuardOutboundEnabled: enabled });
      setEnabled(res.llmGuardOutboundEnabled);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.failedToSave'));
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-4"
    >
      {error && <p className="text-red-400 text-sm bg-red-950/50 rounded-lg px-3 py-2">{error}</p>}
      {saved && <p className="text-green-400 text-sm">{t('common.saved')}</p>}

      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldIcon size={18} className="text-blue-400" />
          <h2 className="text-base font-semibold text-gray-100">{t('securitySettings.title')}</h2>
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 mt-1 accent-blue-600"
          />
          <span className="text-gray-200">
            <span className="block font-medium">{t('securitySettings.scanOutbound')}</span>
            <span className="block text-sm text-gray-400">
              {t('securitySettings.scanOutboundDesc')}
            </span>
          </span>
        </label>

        {!enabled && (
          <p className="text-amber-300 text-sm bg-amber-950/40 border border-amber-800/40 rounded-lg px-3 py-2">
            {t('securitySettings.warning')}
          </p>
        )}

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-6 py-2.5 text-white hover:bg-blue-700 font-medium transition"
        >
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}
