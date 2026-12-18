import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api';
import { useT } from '../i18n';
import { TrashIcon } from './Icons';

export function DeleteAccount() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const t = useT();
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    if (!password) {
      setError(t('deleteAccount.enterPasswordError'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.deleteAccount(password);
      logout();
      navigate('/', { replace: true });
    } catch (e) {
      setError((e as Error).message ?? t('deleteAccount.failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gray-800/40 border border-red-800/40 rounded-xl p-5 space-y-3">
      <h2 className="text-sm font-semibold text-red-300 flex items-center gap-2">
        <TrashIcon size={18} className="text-red-400" />
        {t('deleteAccount.title')}
      </h2>
      <p className="text-xs text-gray-400">
        {t('deleteAccount.description')}
      </p>
      <p className="text-xs text-gray-300">
        Deleting your account cancels Stripe subscriptions immediately and
        expires open checkout links. If we cannot confirm cancellation, your
        account stays open. Contact support for custom billing arrangements.
      </p>

      {!confirming ? (
        <button
          onClick={() => setConfirming(true)}
          className="px-3 py-2 rounded-lg text-sm font-medium bg-red-900/60 text-red-200 border border-red-800/60 hover:bg-red-900 transition"
        >
          {t('deleteAccount.deleteButton')}
        </button>
      ) : (
        <div className="space-y-3">
          <input
            type="password"
            placeholder={t('deleteAccount.enterPassword')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-gray-100 text-sm focus:outline-none focus:border-red-500"
            disabled={loading}
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={handleDelete}
              disabled={loading}
              className="px-3 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-500 transition disabled:opacity-50"
            >
              {loading ? t('deleteAccount.deleting') : t('deleteAccount.confirm')}
            </button>
            <button
              onClick={() => { setConfirming(false); setPassword(''); setError(''); }}
              disabled={loading}
              className="px-3 py-2 rounded-lg text-sm font-medium bg-gray-700 text-gray-200 hover:bg-gray-600 transition disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}