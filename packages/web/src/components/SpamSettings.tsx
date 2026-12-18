import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { useT } from '../i18n';
import { BanIcon } from './Icons';

interface Config {
  enabled: boolean;
  sensitivity: 'low' | 'medium' | 'high' | 'custom';
  allowlist: string[];
  blocklist: string[];
  keywordRules: { keyword: string; action: 'flag' | 'block'; score: number }[];
  blockContentTypes: string[];
}

export function SpamSettings() {
  const t = useT();
  const [config, setConfig] = useState<Config | null>(null);
  const [allowlist, setAllowlist] = useState('');
  const [blocklist, setBlocklist] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const c = (await api.getSpamSettings()) as Config;
    setConfig(c);
    setAllowlist(c.allowlist.join(', '));
    setBlocklist(c.blocklist.join(', '));
  };
  if (!config) {
    load().catch((e) => setError(e instanceof Error ? e.message : t('common.failedToLoad')));
    return <p className="text-gray-500">{t('common.loading')}</p>;
  }

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await api.updateSpamSettings({
        enabled: config.enabled,
        sensitivity: config.sensitivity,
        allowlist: allowlist.split(',').map((s) => s.trim()).filter(Boolean),
        blocklist: blocklist.split(',').map((s) => s.trim()).filter(Boolean),
        keywordRules: config.keywordRules,
        blockContentTypes: config.blockContentTypes,
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.failedToSave'));
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {error && <p className="text-red-400 text-sm bg-red-950/50 rounded-lg px-3 py-2">{error}</p>}
      {saved && <p className="text-green-400 text-sm">{t('common.saved')}</p>}

      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BanIcon size={18} className="text-blue-400" />
          <h2 className="text-base font-semibold text-gray-100">{t('spamFilter.title')}</h2>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            className="w-4 h-4 accent-blue-600"
          />
          <span className="text-gray-200">{t('spamFilter.enable')}</span>
        </label>

        <label className="block">
          <span className="block text-sm font-medium text-gray-300 mb-1">{t('spamFilter.sensitivity')}</span>
          <select
            className="w-full bg-gray-900 border border-gray-700/50 rounded-lg px-3 py-2.5 text-gray-100 focus:border-blue-500 focus:outline-none"
            value={config.sensitivity}
            onChange={(e) => setConfig({ ...config, sensitivity: e.target.value as Config['sensitivity'] })}
          >
            <option value="low">{t('spamFilter.low')}</option>
            <option value="medium">{t('spamFilter.medium')}</option>
            <option value="high">{t('spamFilter.high')}</option>
            <option value="custom">{t('spamFilter.custom')}</option>
          </select>
        </label>

        <label className="block">
          <span className="block text-sm font-medium text-gray-300 mb-1">{t('spamFilter.allowlist')}</span>
          <input
            className="w-full bg-gray-900 border border-gray-700/50 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            value={allowlist}
            onChange={(e) => setAllowlist(e.target.value)}
          />
        </label>

        <label className="block">
          <span className="block text-sm font-medium text-gray-300 mb-1">{t('spamFilter.blocklist')}</span>
          <input
            className="w-full bg-gray-900 border border-gray-700/50 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            value={blocklist}
            onChange={(e) => setBlocklist(e.target.value)}
          />
        </label>

        <button type="submit" className="rounded-lg bg-blue-600 px-6 py-2.5 text-white hover:bg-blue-700 font-medium transition">
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}
