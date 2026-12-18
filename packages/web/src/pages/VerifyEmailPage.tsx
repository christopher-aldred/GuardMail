import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useT } from '../i18n';
import { ShieldIcon, CheckIcon } from '../components/Icons';
import { PublicNav } from '../components/PublicNav';
import { useSeo } from '../hooks/useSeo';

type State = 'verifying' | 'success' | 'error';

export function VerifyEmailPage() {
  const t = useT();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<State>('verifying');
  const [message, setMessage] = useState('');

  useSeo({
    title: "Verify Your Email Address | Guard Mail",
    description: "Confirm your Guard Mail email address to activate your secure AI agent mailbox.",
    path: "/verify-email",
    noindex: true,
  });

  useEffect(() => {
    if (!token) {
      setState('error');
      setMessage(t('auth.verifyNoToken'));
      return;
    }
    api
      .verifyEmail(token)
      .then((res) => {
        setState('success');
        setMessage(res.message);
      })
      .catch((e: unknown) => {
        setState('error');
        setMessage(e instanceof Error ? e.message : t('auth.verifyFailed'));
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 relative">
      <div className="hero-bg" />
      <div className="relative z-10">
        <PublicNav />
        <div className="flex flex-col items-center justify-center px-6 py-12">
        <div className="max-w-md w-full bg-gray-800/40 border border-gray-700/50 rounded-xl p-8 text-center fade-up">
          <div className="flex justify-center mb-4">
            <ShieldIcon size={36} className="text-blue-400" />
          </div>
          <h1 className="text-xl font-bold mb-3">
            {state === 'verifying' && t('auth.verifyTitle')}
            {state === 'success' && t('auth.verifySuccessTitle')}
            {state === 'error' && t('auth.verifyFailedTitle')}
          </h1>
          <p className="text-sm text-gray-400 mb-6">{message}</p>
          {state === 'success' && (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-5 py-2.5 rounded-lg text-white text-sm font-medium transition"
            >
              <CheckIcon size={16} /> {t('auth.continueLogin')}
            </Link>
          )}
          {state !== 'success' && (
            <Link
              to="/"
              className="inline-flex items-center gap-2 border border-gray-700 hover:border-gray-600 px-5 py-2.5 rounded-lg text-gray-300 text-sm font-medium transition"
            >
              {t('auth.backToHome')}
            </Link>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
