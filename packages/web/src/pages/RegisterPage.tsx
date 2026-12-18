import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import { PublicNav } from '../components/PublicNav';
import { useSeo } from "../hooks/useSeo";
import { useAuthRedirect } from '../hooks/useAuthRedirect';

export function RegisterPage() {
  const { user, register } = useAuth();
  const t = useT();
  const { tier, tierCard } = useAuthRedirect(user?.id);
  const [params] = useSearchParams();
  const ref = params.get("ref") ?? undefined;
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useSeo({
    title: "Create a Free Secure AI Agent Email Account | Guard Mail",
    description:
      "Sign up for Guard Mail and get a free @aiguard.email address with LLM Guard prompt-injection protection, spam filtering, and MCP server access for your AI agents. No credit card required.",
    path: "/register",
  });

  if (user) return <p role="status" className="p-6 text-center">Redirecting…</p>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await register(username, email, password, ref);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.registerFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 relative">
      <div className="hero-bg" />
      <div className="relative z-10">
        <PublicNav />
        <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
        <form onSubmit={submit} className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-6 space-y-4">
          <h1 className="text-xl font-bold text-center">{t('auth.registerTitle')}</h1>
          {error && <p className="text-red-400 text-sm bg-red-950/50 rounded-lg px-3 py-2">{error}</p>}
          <input
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            placeholder={t('auth.usernameMin')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            minLength={3}
          />
          <input
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            type="email"
            placeholder={t('auth.yourExistingEmail')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            type="password"
            placeholder={t('auth.passwordMin')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
          />
          <button
            className="w-full rounded-lg bg-blue-600 px-3 py-2.5 text-white hover:bg-blue-700 font-medium disabled:opacity-50"
            type="submit"
            disabled={loading}
          >
            {loading ? t('auth.creatingAccount') : t('auth.register')}
          </button>
          <p className="text-sm text-center text-gray-400">
            {t('auth.alreadyHaveAccount')}{' '}
            <Link to={tierCard ? `/login?tier=${tier}` : '/login'} className="text-blue-400 hover:underline">{t('auth.loginTitle')}</Link>
          </p>
          {tierCard ? (
            <p className="text-xs text-center text-gray-500">
              {t('auth.signUpUpgradeNote', { tier: t(`tiers.${tier!}`), price: tierCard.priceLabel })}
            </p>
          ) : (
            <p className="text-xs text-center text-gray-500">
              {t('auth.signUpFreeNote')}
            </p>
          )}
        </form>
        </div>
        </div>
      </div>
    </div>
  );
}
