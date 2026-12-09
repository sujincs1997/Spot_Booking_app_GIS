import { Compass, Globe, LogOut, Menu, ShieldCheck, Ticket, UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function Navbar() {
  const { user, lang, setLang, t, logout } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#6B1D2F] text-[#FFFDF8] shadow-sm'
        : 'text-[#4A121F] hover:bg-[#F7EFE0]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#FFFDF8]/95 backdrop-blur border-b border-[#E7D8BE]">
      <div className="h-1.5 w-full temple-border-pattern" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6B1D2F] to-[#D97706] flex items-center justify-center text-[#FFFDF8] shadow-sm group-hover:scale-105 transition-transform">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-xl font-bold tracking-tight text-[#4A121F] leading-none">
                {t('brandName')}
              </div>
              <div className="text-[11px] font-medium text-[#8C5A2B] tracking-wide">
                {t('brandTagline')}
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5">
            <NavLink to="/" end className={navLinkClass}>
              {t('navTemples')}
            </NavLink>
            {user && (
              <NavLink to="/my-bookings" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Ticket className="w-4 h-4" />
                  {t('navMyBookings')}
                </span>
              </NavLink>
            )}
            <NavLink to="/display/1" className={navLinkClass}>
              {t('navDisplay')}
            </NavLink>
            {(user?.role === 'operator' || user?.role === 'admin') && (
              <NavLink to="/operator" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4" />
                  {t('navOperator')}
                </span>
              </NavLink>
            )}
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {t('navAdmin')}
                </span>
              </NavLink>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ml' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D4B98C] bg-[#F7EFE0] text-xs font-semibold text-[#4A121F] hover:bg-[#EFE0C4] transition"
              aria-label="Toggle Language"
            >
              <Globe className="w-3.5 h-3.5 text-[#D97706]" />
              {lang === 'en' ? 'മലയാളം' : 'English'}
            </button>

            {user ? (
              <div className="flex items-center gap-2.5 pl-2 border-l border-[#E7D8BE]">
                <div className="text-right">
                  <div className="text-xs font-semibold text-[#1F2937] leading-tight">
                    {user.full_name}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#D97706]">
                    {user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-[#6B1D2F] hover:bg-[#F7EFE0] transition"
                  title={t('navLogout')}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-semibold shadow-sm transition"
              >
                {t('navLogin')}
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-[#4A121F] hover:bg-[#F7EFE0]"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E7D8BE] bg-[#FFFDF8] px-4 py-4 space-y-2">
          <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <div className="py-1">{t('navTemples')}</div>
          </NavLink>
          {user && (
            <NavLink
              to="/my-bookings"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <div className="py-1">{t('navMyBookings')}</div>
            </NavLink>
          )}
          <NavLink to="/display/1" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <div className="py-1">{t('navDisplay')}</div>
          </NavLink>
          {(user?.role === 'operator' || user?.role === 'admin') && (
            <NavLink to="/operator" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <div className="py-1">{t('navOperator')}</div>
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <div className="py-1">{t('navAdmin')}</div>
            </NavLink>
          )}

          <div className="pt-3 border-t border-[#E7D8BE] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ml' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D4B98C] bg-[#F7EFE0] text-xs font-semibold text-[#4A121F]"
            >
              <Globe className="w-3.5 h-3.5 text-[#D97706]" />
              {lang === 'en' ? 'മലയാളം' : 'English'}
            </button>
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-[#6B1D2F] text-white text-xs font-semibold"
              >
                {t('navLogout')} ({user.role})
              </button>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#D97706] text-white text-sm font-semibold"
              >
                {t('navLogin')}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
