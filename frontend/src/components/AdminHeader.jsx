import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Shield } from 'lucide-react';
import { authApi } from '../services/api.js';

export default function AdminHeader() {
  const navigate = useNavigate();

  const handleLogout = () => {
    authApi.logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/95 backdrop-blur-sm text-ink">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/admin" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink">
            <Shield className="h-4 w-4" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-lg font-medium tracking-tight text-ink">Smart Karnataka Nyaya</span>
            <span className="text-xs text-ink-subtle">Admin</span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          <span className="rounded-md border border-line bg-paper-alt px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Admin
          </span>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-alertRed"
            type="button"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
