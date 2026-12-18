import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { useRef } from 'react';
import { useAuth } from './auth/AuthContext';
import { useT } from './i18n';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import {
  ShieldIcon, InboxIcon, SendIcon, PencilIcon, BanIcon, LockIcon,
  SettingsIcon, LogOutIcon, DocIcon, ScanIcon, ChartIcon, KeyIcon,
} from './components/Icons';

const navItems = [
  { to: '/app/inbox', labelKey: 'app.inbox', Icon: InboxIcon },
  { to: '/app/scanning', labelKey: 'app.scanning', Icon: ScanIcon },
  { to: '/app/sent', labelKey: 'app.sent', Icon: SendIcon },
  { to: '/app/compose', labelKey: 'app.compose', Icon: PencilIcon },
  { to: '/app/spam', labelKey: 'app.spam', Icon: BanIcon },
  { to: '/app/quarantine', labelKey: 'app.quarantine', Icon: LockIcon },
  { to: '/app/settings', labelKey: 'app.settings', Icon: SettingsIcon },
  { to: '/app/api', labelKey: 'app.api', Icon: KeyIcon },
];

const adminNavItems = [
  { to: '/app/admin', labelKey: 'app.admin', Icon: ChartIcon },
];

export default function App() {
  const { user, logout } = useAuth();
  const t = useT();
  const navigate = useNavigate();
  const mobileMenu = useRef<HTMLDialogElement>(null);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${
      isActive
        ? 'bg-blue-600 text-white'
        : 'text-gray-400 hover:text-white hover:bg-gray-800'
    }`;

  return (
    <div className="min-h-screen flex bg-gray-900 text-gray-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 flex-col bg-gray-800/50 border-r border-gray-700/50 p-4">
        <Link to="/" className="flex items-center gap-2 mb-8 px-2">
          <ShieldIcon size={22} className="text-blue-400" />
          <span className="font-bold text-lg">{t("brand.name")}</span>
        </Link>
        <nav className="flex flex-col gap-1 flex-1">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass}>
              <item.Icon size={18} />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          ))}
          {user?.role === 'admin' && adminNavItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass}>
              <item.Icon size={18} />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-gray-700/50 pt-4 mt-4 space-y-1">
          <Link to="/docs" className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-gray-800 transition">
            <DocIcon size={18} />
            <span>{t("app.docs")}</span>
          </Link>
          {user && (
            <p className="text-xs text-gray-500 mb-2 px-3 truncate">{user.customEmail}</p>
          )}
          <LanguageSwitcher className="px-1 pb-1" />
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-gray-800 transition"
          >
            <LogOutIcon size={18} />
            <span>{t("nav.logout")}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-30 bg-gray-800 border-b border-gray-700/50 px-4 py-3 flex items-center justify-between">
        <Link to="/app" className="flex items-center gap-2">
          <ShieldIcon size={20} className="text-blue-400" />
          <span className="font-bold">{t("brand.name")}</span>
        </Link>
        <button
          aria-label="Open navigation"
          aria-haspopup="dialog"
          onClick={() => mobileMenu.current?.showModal()}
          className="p-2 rounded-lg hover:bg-gray-700"
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 12h18M3 6h18M3 18h18" />
          </svg>
        </button>
      </div>

      {/* Mobile Sidebar */}
      <dialog
        ref={mobileMenu}
        aria-label="Navigation"
        className="m-0 ml-auto h-full max-h-full w-64 bg-gray-800 text-gray-100 backdrop:bg-black/50 overflow-y-auto"
        onClick={e => { if (e.target === e.currentTarget) mobileMenu.current?.close(); }}
      >
        <div className="min-h-full p-4 flex flex-col">
          <button
            className="self-end p-2 mb-3 rounded-lg hover:bg-gray-700"
            onClick={() => mobileMenu.current?.close()}
          >
            Close
          </button>
          <nav className="flex flex-col gap-1 flex-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={linkClass}
                onClick={() => mobileMenu.current?.close()}
              >
                <item.Icon size={18} />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            ))}
            {user?.role === 'admin' && adminNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={linkClass}
                onClick={() => mobileMenu.current?.close()}
              >
                <item.Icon size={18} />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            ))}
            <Link
              to="/docs"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-gray-800 transition"
              onClick={() => mobileMenu.current?.close()}
            >
              <DocIcon size={18} />
              <span>{t("app.docs")}</span>
            </Link>
          </nav>
          <div className="border-t border-gray-700/50 pt-4 mt-4">
            {user && (
              <p className="text-xs text-gray-500 mb-2 px-3 truncate">{user.customEmail}</p>
            )}
            <LanguageSwitcher className="px-1 pb-1" />
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-gray-800 transition"
            >
              <LogOutIcon size={18} />
              <span>{t("nav.logout")}</span>
            </button>
          </div>
        </div>
      </dialog>

      {/* Main Content */}
      <main className="flex-1 overflow-auto pt-14 md:pt-0">
        <Outlet />
      </main>
    </div>
  );
}
