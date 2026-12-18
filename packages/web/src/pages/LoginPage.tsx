import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useT } from '../i18n';
import { PublicNav } from '../components/PublicNav';
import { useSeo } from "../hooks/useSeo";
import { useAuthRedirect } from '../hooks/useAuthRedirect';

export function LoginPage() {
  const { user, login } = useAuth();
  const t = useT();
  const { tier, tierCard } = useAuthRedirect(user?.id);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useSeo({
    title: "Log In to Guard Mail — Secure AI Agent Email | Guard Mail",
    description:
      "Log in to your Guard Mail account to access your secure, LLM-Guard-scanned AI agent inbox, quarantine, spam settings, API keys, and MCP server.",
    path: "/login",
  });

  if (user) return <p role="status" className="p-6 text-center">Redirecting…</p>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.loginFailed'));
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
          <h1 className="text-xl font-bold text-center">{t('auth.loginTitle')}</h1>
          {error && <p className="text-red-400 text-sm bg-red-950/50 rounded-lg px-3 py-2">{error}</p>}
          <input
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            placeholder={t('auth.usernameOrEmail')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none"
            type="password"
            placeholder={t('auth.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            className="w-full rounded-lg bg-blue-600 px-3 py-2.5 text-white hover:bg-blue-700 font-medium disabled:opacity-50"
            type="submit"
            disabled={loading}
          >
            {loading ? t('auth.loggingIn') : t('auth.loginTitle')}
          </button>
          <div className="flex items-center justify-between text-sm">
            <Link to="/forgot-password" className="text-blue-400 hover:underline">{t('auth.forgotPassword')}</Link>
            <span className="text-gray-400">
              {t('auth.noAccount')}{' '}
              <Link to={tierCard ? `/register?tier=${tier}` : '/register'} className="text-blue-400 hover:underline">{t('auth.register')}</Link>
            </span>
          </div>
        </form>
        </div>
        </div>
      </div>
    </div>
  );
}
