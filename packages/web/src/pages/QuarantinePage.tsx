import { useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import { useT } from '../i18n';
import { EmailList } from '../components/EmailList';
import { LockIcon } from '../components/Icons';

export function QuarantinePage() {
  const t = useT();
  const [emails, setEmails] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEmails = useCallback(() => {
    api.listQuarantine()
      .then(setEmails)
      .catch((e) => setError(e instanceof Error ? e.message : t('common.failedToLoad')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchEmails();
    const interval = setInterval(fetchEmails, 30_000);
    return () => clearInterval(interval);
  }, [fetchEmails]);

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">
      <h1 className="text-xl font-bold mb-4 text-gray-100 flex items-center gap-2"><LockIcon size={20} className="text-blue-400" /> {t('app.quarantine')}</h1>
      <p className="text-sm text-gray-500 mb-3">{t('quarantine.description')}</p>
      {loading && <p className="text-gray-500">{t('common.loading')}</p>}
      {error && <p className="text-red-400">{error}</p>}
      {!loading && !error && <EmailList emails={emails as any} />}
    </div>
  );
}
