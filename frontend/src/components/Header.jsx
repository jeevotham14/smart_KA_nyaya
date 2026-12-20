import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Languages, Menu, Scale, Search, X, LogOut, User, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import NotificationBell from './NotificationBell.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { authApi } from '../services/api.js';
import { getRoleBadge, getHomeRoute, isCitizen } from '../utils/roleUtils.js';

export default function Header() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isKn = i18n.language === 'kn';
  const nextLang = i18n.language === 'en' ? 'kn' : 'en';

  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const moreRef = useRef(null);

  const token = localStorage.getItem('smartNyayaToken');
  const role = localStorage.getItem('role');

  let displayName = 'User';
  try {
    const rawUser = localStorage.getItem('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const val = parsed?.name || parsed?.full_name;
      displayName = typeof val === 'string' ? val : 'User';
    }
  } catch {
    displayName = 'User';
  }

  const roleBadge = getRoleBadge(role);

  const primaryNav = [
    { label: isKn ? 'AI ಮಾರ್ಗದರ್ಶನ' : 'AI Guidance', path: '/ai-legal-guidance' },
    { label: isKn ? 'ವಕೀಲರು' : 'Advocates', path: '/advocates' },
    { label: isKn ? 'ಕಾನೂನು ನೆರವು' : 'Legal Aid', path: '/legal-aid' },
    { label: isKn ? 'ದಾಖಲೆಗಳು' : 'Documents', path: '/document-generator' },
    { label: isKn ? 'ತುರ್ತು ಸಹಾಯ' : 'Emergency', path: '/emergency' },
  ];

  const citizenLinks = isCitizen(role)
    ? [
        { name: isKn ? 'ನನ್ನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್' : 'Dashboard', path: '/dashboard' },
        { name: isKn ? 'ನನ್ನ ಸಮಾಲೋಚನೆಗಳು' : 'My Consultations', path: '/consultations' },
        { name: isKn ? 'ನನ್ನ ವಿನಂತಿಗಳು' : 'Broadcast Requests', path: '/consultation-broadcasts' },
      ]
    : [];

  const serviceLinks = [
    { name: isKn ? 'ಪ್ರಕರಣದ ಫಲಿತಾಂಶ' : 'Case Outcome', path: '/case-outcome' },
    { name: isKn ? 'ಮಹಿಳಾ ಸಂರಕ್ಷಣೆ' : 'Women Protection', path: '/women-protection' },
    { name: isKn ? 'ಕಚೇರಿಗಳ ಪಟ್ಟಿ' : 'Directory', path: '/directory' },
    { name: isKn ? 'ಪ್ರಕರಣ ಟ್ರ್ಯಾಕರ್' : 'Case Tracker', path: '/case-tracker' },
  ];

  const toolLinks = [
    { name: isKn ? 'ಮಾರ್ಗದರ್ಶಿತ ದೂರು' : 'Guided Intake', path: '/guided-intake' },
    { name: isKn ? 'ನ್ಯಾಯಾಲಯ ಶುಲ್ಕ ಕ್ಯಾಲ್ಕುಲೇಟರ್' : 'Court Fee Calculator', path: '/court-fee-calculator' },
    { name: isKn ? 'ಕಾಲಮಿತಿ ಪರೀಕ್ಷಕ' : 'Limitation Checker', path: '/limitation-checker' },
    { name: isKn ? 'ಕಾನೂನು ಹಕ್ಕುಗಳ ವಿವರಣೆ' : 'Rights Explainer', path: '/rights-explainer' },
    { name: isKn ? 'ವಕಾಲತ್‌ನಾಮ ಜನರೇಟರ್' : 'Vakalatnama Generator', path: '/vakalatnama' },
  ];

  const infoLinks = [
    { name: isKn ? 'ನಮ್ಮ ಬಗ್ಗೆ' : 'About', path: '/about' },
    { name: isKn ? 'ಸಂಪರ್ಕಿಸಿ' : 'Contact', path: '/contact' },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleLogout = () => {
    authApi.logout();
    setOpen(false);
    navigate('/login');
  };

  const handleModalSearchSubmit = (e) => {
    e?.preventDefault();
    if (!searchQuery.trim()) return;
    const q = searchQuery.trim();
    setSearchQuery('');
    setSearchModalOpen(false);
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const QUICK_SUGGESTIONS = isKn
    ? [
        'ಪೊಲೀಸ್ ಎಫ್‌ಐಆರ್ ದಾಖಲಿಸುವ ವಿಧಾನ?',
        'ಉಚಿತ ಕಾನೂನು ನೆರವಿಗೆ ಯಾರು ಅರ್ಹರು?',
        'ಆನ್‌ಲೈನ್ ಸೈಬರ್ ವಂಚನೆ ದೂರು',
        'ಮನೆ ಬಾಡಿಗೆ ಒಪ್ಪಂದ ನಿಯಮಗಳು',
        'ಗೃಹ ಹಿಂಸೆ ರಕ್ಷಣಾ ಆದೇಶ',
      ]
    : [
        'How to file FIR for UPI fraud?',
        'Who is eligible for free legal aid?',
        'Rental agreement rules in Karnataka',
        'Domestic violence protection order',
        'Cheque bounce notice process',
      ];

  const navLinkClass = ({ isActive }) =>
    `px-2.5 py-1.5 rounded-md text-sm transition-colors whitespace-nowrap ${
      isActive
        ? 'font-medium text-ink bg-paper-alt'
        : 'text-ink-muted hover:text-ink hover:bg-paper-alt/60'
    }`;

  return (
    <>
      <header
        className={`sticky top-0 z-50 border-b border-line transition-colors ${
          scrolled ? 'bg-paper/95 backdrop-blur-sm' : 'bg-paper'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink transition-colors group-hover:border-line-strong">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-serif text-lg font-medium tracking-tight text-ink">
              {t('title')}
            </span>
          </Link>

          {/* Primary Single-Row Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {primaryNav.map((item) => (
              <NavLink key={item.path} to={item.path} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}

            {/* Clean More Dropdown */}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                  moreOpen ? 'text-ink bg-paper-alt font-medium' : 'text-ink-muted hover:text-ink hover:bg-paper-alt/60'
                }`}
              >
                <span>{isKn ? 'ಇನ್ನಷ್ಟು' : 'More'}</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
              </button>

              {moreOpen && (
                <div className="absolute right-0 mt-2 w-[28rem] rounded-xl border border-line bg-white p-4 shadow-premium z-50 animate-scale-in">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-4">
                      {citizenLinks.length > 0 && (
                        <div>
                          <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                            {isKn ? 'ನನ್ನ ಖಾತೆ' : 'Account'}
                          </p>
                          <div className="space-y-0.5">
                            {citizenLinks.map((item) => (
                              <Link
                                key={item.path}
                                to={item.path}
                                onClick={() => setMoreOpen(false)}
                                className="block rounded-md px-2 py-1.5 text-sm text-ink-muted hover:bg-paper hover:text-ink transition-colors"
                              >
                                {item.name}
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                          {isKn ? 'ಸೇವೆಗಳು' : 'Services'}
                        </p>
                        <div className="space-y-0.5">
                          {serviceLinks.map((item) => (
                            <Link
                              key={item.path}
                              to={item.path}
                              onClick={() => setMoreOpen(false)}
                              className="block rounded-md px-2 py-1.5 text-sm text-ink-muted hover:bg-paper hover:text-ink transition-colors"
                            >
                              {item.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                          {isKn ? 'ಪರಿಕರಗಳು' : 'Tools'}
                        </p>
                        <div className="space-y-0.5">
                          {toolLinks.map((item) => (
                            <Link
                              key={item.path}
                              to={item.path}
                              onClick={() => setMoreOpen(false)}
                              className="block rounded-md px-2 py-1.5 text-sm text-ink-muted hover:bg-paper hover:text-ink transition-colors"
                            >
                              {item.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                      <div className="border-t border-line pt-2 flex gap-3 px-2">
                        {infoLinks.map((item) => (
                          <Link
                            key={item.path}
                            to={item.path}
                            onClick={() => setMoreOpen(false)}
                            className="text-xs text-ink-subtle hover:text-ink transition-colors"
                          >
                            {item.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Desktop Right Actions */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSearchModalOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
              aria-label="Global Search"
              title="Search"
              type="button"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
              onClick={() => i18n.changeLanguage(nextLang)}
              type="button"
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              {i18n.language === 'en' ? 'ಕನ್ನಡ' : 'EN'}
            </button>

            {token ? (
              <div className="flex items-center gap-2">
                <ErrorBoundary fallback={null}>
                  <NotificationBell />
                </ErrorBoundary>

                <Link
                  to={getHomeRoute(role)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong"
                  title={displayName}
                >
                  <User className="h-3.5 w-3.5 text-ink-muted" />
                  <span className="max-w-[110px] truncate">{displayName}</span>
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
            ) : (
              <Link
                className="inline-flex h-9 items-center rounded-lg bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-navy-800"
                to="/login"
              >
                {t('login')}
              </Link>
            )}
          </div>

          {/* Mobile Buttons */}
          <div className="flex items-center gap-2 lg:hidden">
            <button
              onClick={() => setSearchModalOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink-muted"
              aria-label="Global Search"
              type="button"
            >
              <Search className="h-4 w-4" />
            </button>
            {token && (
              <ErrorBoundary fallback={null}>
                <NotificationBell />
              </ErrorBoundary>
            )}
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

        {/* Mobile Drawer */}
        {open && (
          <nav className="border-t border-line bg-paper lg:hidden max-h-[80vh] overflow-y-auto">
            <div className="mx-auto max-w-7xl px-4 py-4 space-y-5">
              <div className="space-y-1">
                <NavLink to="/" className={navLinkClass} onClick={() => setOpen(false)}>
                  {t('nav.home')}
                </NavLink>
                {primaryNav.map((item) => (
                  <NavLink key={item.path} to={item.path} className={navLinkClass} onClick={() => setOpen(false)}>
                    {item.label}
                  </NavLink>
                ))}
              </div>

              {citizenLinks.length > 0 && (
                <div className="border-t border-line pt-4">
                  <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    {isKn ? 'ನನ್ನ ಖಾತೆ' : 'Account'}
                  </p>
                  <div className="grid grid-cols-1 gap-1">
                    {citizenLinks.map((item) => (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => setOpen(false)}
                        className="rounded-md px-2.5 py-1.5 text-sm text-ink-muted hover:bg-paper-alt hover:text-ink"
                      >
                        {item.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-line pt-4">
                <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                  {isKn ? 'ಸೇವೆಗಳು ಮತ್ತು ಪರಿಕರಗಳು' : 'Services & Tools'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {[...serviceLinks, ...toolLinks, ...infoLinks].map((item) => (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setOpen(false)}
                      className="rounded-md px-2.5 py-1.5 text-sm text-ink-muted hover:bg-paper-alt hover:text-ink"
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="border-t border-line pt-4 flex items-center justify-between gap-3">
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-ink-muted"
                  onClick={() => i18n.changeLanguage(nextLang)}
                  type="button"
                >
                  <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                  {i18n.language === 'en' ? 'ಕನ್ನಡ' : 'English'}
                </button>

                {token ? (
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-alertRed"
                    type="button"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Logout
                  </button>
                ) : (
                  <Link
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center rounded-lg bg-ink px-4 py-2 text-sm font-medium text-paper"
                    to="/login"
                  >
                    {t('login')}
                  </Link>
                )}
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* Search Modal */}
      {searchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-ink/30 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setSearchModalOpen(false)}
        >
          <div
            className="relative w-full max-w-xl rounded-xl border border-line bg-white p-5 shadow-premium"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                {isKn ? 'ಕಾನೂನು ಶೋಧನೆ' : 'Search Legal Guidance'}
              </p>
              <button
                onClick={() => setSearchModalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-paper-alt hover:text-ink transition-colors"
                type="button"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleModalSearchSubmit}>
              <div className="relative flex items-center">
                <Search className="absolute left-3.5 h-4 w-4 text-ink-subtle" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isKn ? 'ಯಾವುದೇ ಕಾನೂನು ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ…' : 'Ask a legal question or search services…'}
                  className="w-full rounded-lg border border-line bg-paper py-2.5 pl-10 pr-24 text-sm text-ink placeholder-ink-subtle outline-none focus:border-line-strong focus:bg-white transition-colors"
                />
                <button
                  type="submit"
                  disabled={!searchQuery.trim()}
                  className="absolute right-1.5 rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-paper hover:bg-navy-800 disabled:opacity-40 transition-colors"
                >
                  {isKn ? 'ಹುಡುಕಿ' : 'Search'}
                </button>
              </div>
            </form>

            <div className="mt-4 pt-3 border-t border-line">
              <p className="text-xs text-ink-subtle mb-2">
                {isKn ? 'ಜನಪ್ರಿಯ ಪ್ರಶ್ನೆಗಳು' : 'Common questions'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((sug, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSearchModalOpen(false);
                      navigate(`/search?q=${encodeURIComponent(sug)}`);
                    }}
                    className="rounded-md border border-line bg-paper px-2.5 py-1 text-xs text-ink-muted hover:border-line-strong hover:text-ink transition-colors"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
