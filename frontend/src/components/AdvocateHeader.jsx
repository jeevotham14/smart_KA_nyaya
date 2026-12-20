import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Languages, Menu, Scale, X, LogOut, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import NotificationBell from './NotificationBell.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { authApi } from '../services/api.js';
import { getRoleBadge } from '../utils/roleUtils.js';

export default function AdvocateHeader() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const isKn = i18n.language === 'kn';
  const nextLang = i18n.language === 'en' ? 'kn' : 'en';

  const [open, setOpen] = useState(false);

  const role = localStorage.getItem('role');
  const roleBadge = getRoleBadge(role);

  let displayName = 'Advocate';
  try {
    const rawUser = localStorage.getItem('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const val = parsed?.name || parsed?.full_name;
      displayName = typeof val === 'string' ? val : 'Advocate';
    }
  } catch {
    displayName = 'Advocate';
  }

  const navItems = [
    { label: isKn ? 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್' : 'Dashboard', path: '/advocate/dashboard' },
    { label: isKn ? 'ಸಮಾಲೋಚನೆಗಳು' : 'Consultations', path: '/consultations' },
    { label: isKn ? 'ಪ್ರಸಾರ ಕೋರಿಕೆಗಳು' : 'Broadcasts', path: '/consultation-broadcasts' },
    { label: isKn ? 'ಲಭ್ಯತೆ' : 'Availability', path: '/advocate/availability' },
    { label: isKn ? 'ಪ್ರೊಫೈಲ್' : 'Profile', path: '/advocate/profile' },
  ];

  const handleLogout = () => {
    authApi.logout();
    setOpen(false);
    navigate('/advocate/login');
  };

  const navLinkClass = ({ isActive }) =>
    `px-2.5 py-1.5 rounded-md text-sm transition-colors ${
      isActive
        ? 'font-medium text-ink bg-paper-alt'
        : 'text-ink-muted hover:text-ink hover:bg-paper-alt/60'
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/95 backdrop-blur-sm text-ink">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/advocate/dashboard" className="flex items-center gap-2.5 shrink-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink">
            <Scale className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-lg font-medium tracking-tight text-ink">
              {isKn ? 'ಸ್ಮಾರ್ಟ್ ಕರ್ನಾಟಕ ನ್ಯಾಯ' : 'Smart Karnataka Nyaya'}
            </span>
            <span className="hidden sm:inline text-xs text-ink-subtle">
              {isKn ? 'ವಕೀಲರು' : 'Advocate'}
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => (
            <NavLink key={item.path} to={item.path} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <button
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            onClick={() => i18n.changeLanguage(nextLang)}
            type="button"
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            {i18n.language === 'en' ? 'ಕನ್ನಡ' : 'EN'}
          </button>

          <ErrorBoundary fallback={null}>
            <NotificationBell />
          </ErrorBoundary>

          <Link
            to="/advocate/profile"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong"
            title={displayName}
          >
            <User className="h-3.5 w-3.5 text-ink-muted" />
            <span className="max-w-[120px] truncate">{displayName}</span>
            {roleBadge && (
              <span className="rounded bg-paper-alt px-1.5 py-0.5 text-[10px] font-medium uppercase text-ink-muted">
                {roleBadge}
              </span>
            )}
          </Link>

          <button
            onClick={handleLogout}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink-muted transition-colors hover:border-line-strong hover:text-alertRed"
            title="Logout"
            type="button"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ErrorBoundary fallback={null}>
            <NotificationBell />
          </ErrorBoundary>
          <button
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink"
            onClick={() => setOpen((v) => !v)}
            type="button"
            aria-label="Menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-line bg-paper lg:hidden">
          <div className="mx-auto max-w-7xl px-4 py-4 space-y-3">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={navLinkClass}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </NavLink>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-line">
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-muted"
                onClick={() => i18n.changeLanguage(nextLang)}
                type="button"
              >
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                {i18n.language === 'en' ? 'ಕನ್ನಡ' : 'English'}
              </button>

              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-alertRed"
                type="button"
              >
                <LogOut className="h-3.5 w-3.5" /> Logout
              </button>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
