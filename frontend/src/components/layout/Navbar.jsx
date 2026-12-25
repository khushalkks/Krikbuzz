import { motion } from 'framer-motion';
import {
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  User,
  Wifi,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../common/Button';

export function BrandLogo() {
  return (
    <Link
      to={ROUTES.HOME}
      className="group flex items-center gap-2.5 focus-visible:outline-none"
      aria-label="Krikbuzz Live Home"
    >
      <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#16A34A] via-[#0D9488] to-[#0284C7] shadow-glowEmerald transition-all duration-300 group-hover:scale-105 group-hover:-rotate-3">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-white drop-shadow-sm"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M7.5 6.5c2.2 3.2 2.2 7.8 0 11" />
          <path d="M16.5 6.5c-2.2 3.2-2.2 7.8 0 11" />
        </svg>
        <span
          className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center"
          aria-hidden="true"
        >
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#7C3AED] opacity-65" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-white bg-[#7C3AED]" />
        </span>
      </div>
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-1.5">
          <span className="font-display text-xl font-extrabold tracking-tight text-[#0F172A]">
            Krikbuzz
          </span>
          <span className="editorial-italic rounded-full border border-emerald-200 bg-gradient-to-r from-emerald-50 via-sky-50 to-violet-50 px-2 py-0.5 text-sm text-[#15803D] shadow-sm">
            Live
          </span>
        </div>
        <span className="mt-0.5 text-[9.5px] font-bold tracking-[0.2em] text-[#64748B]">
          DAYLIGHT BROADCAST STUDIO
        </span>
      </div>
    </Link>
  );
}

const QUICK_LINKS = [
  { label: 'Overview', to: ROUTES.HOME, end: true },
  { label: 'Live Hub', to: ROUTES.LIVE },
  { label: 'Match Centre', to: ROUTES.MATCH_CENTRE_DEFAULT },
  { label: 'Predictions', to: ROUTES.PREDICTIONS },
  { label: 'Leaderboard', to: ROUTES.LEADERBOARD },
  { label: 'Fan Zone', to: ROUTES.FAN_ZONE },
];

export function Navbar({
  onToggleSidebar,
  isDesktopSidebarOpen = true,
  isMobileSidebarOpen = false,
  socketStatus = 'standby',
  onSearch,
  searchQuery = '',
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, logout } = useAuth();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(ROUTES.LIVE);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate(ROUTES.LOGIN);
  };

  const isRouteActive = (item) => {
    if (item.end) return location.pathname === item.to;
    return location.pathname.startsWith(item.to);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-2xl shadow-[0_6px_30px_-14px_rgba(15,23,42,0.12)]">
      {/* Subtle luminous prism hairline */}
      <div
        className="h-[2.5px] w-full bg-gradient-to-r from-[#16A34A] via-[#0284C7] to-[#7C3AED]"
        aria-hidden="true"
      />
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50 text-[#0F172A] shadow-sm transition-all hover:border-sky-300 hover:shadow-md"
            aria-label={
              isDesktopSidebarOpen
                ? 'Toggle navigation sidebar'
                : 'Open navigation sidebar'
            }
            aria-expanded={isDesktopSidebarOpen || isMobileSidebarOpen}
          >
            <Menu className="h-5 w-5 lg:hidden" aria-hidden="true" />
            {isDesktopSidebarOpen ? (
              <PanelLeftClose
                className="hidden h-5 w-5 text-[#475569] lg:block"
                aria-hidden="true"
              />
            ) : (
              <PanelLeftOpen
                className="hidden h-5 w-5 text-[#16A34A] lg:block"
                aria-hidden="true"
              />
            )}
          </button>
          <BrandLogo />
        </div>

        <nav
          aria-label="Primary quick links"
          className="hidden items-center gap-1 rounded-full border border-slate-200/90 bg-[#F6F9FE]/90 p-1 shadow-inner xl:flex"
        >
          {QUICK_LINKS.map((item) => {
            const active = isRouteActive(item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'text-[#0F172A]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="navbar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-emerald-200/80"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <form
            onSubmit={handleSearchSubmit}
            className="relative hidden md:block"
            role="search"
          >
            <label htmlFor="global-match-search" className="sr-only">
              Search matches, teams, or news
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="global-match-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearch?.(e.target.value)}
              placeholder="Search teams or matches..."
              className="h-9 w-44 rounded-full border border-slate-200/90 bg-[#F6F9FE] pl-8 pr-3.5 text-xs font-medium text-[#0F172A] placeholder:text-slate-400 transition-all focus:w-56 focus:border-[#0284C7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
            />
          </form>

          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold sm:inline-flex ${
              socketStatus === 'connected'
                ? 'border-emerald-200 bg-emerald-50 text-[#15803D]'
                : 'border-sky-200 bg-sky-50 text-[#0369A1]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                socketStatus === 'connected'
                  ? 'animate-pulse bg-[#16A34A]'
                  : 'bg-[#0284C7]'
              }`}
              aria-hidden="true"
            />
            <Wifi className="h-3 w-3" aria-hidden="true" />
            <span>{socketStatus === 'connected' ? 'WS Live' : 'Live Sync'}</span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(ROUTES.ASK_AI)}
            className="hidden rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6366F1] shadow-glowViolet hover:brightness-105 sm:inline-flex"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Ask AI
          </Button>

          {isAuthenticated ? (
            <div className="flex items-center gap-1.5">
              <Button
                to={ROUTES.PROFILE}
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-full border-emerald-200/90 bg-emerald-50/50 hover:bg-emerald-50"
              >
                <User className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                <span className="hidden sm:inline font-semibold">
                  {user?.name?.split(' ')[0] || 'Profile'}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-full hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                to={ROUTES.LOGIN}
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-full"
              >
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign In</span>
              </Button>
              <Button
                to={ROUTES.SIGNUP}
                variant="primary"
                size="sm"
                className="hidden rounded-full shadow-glowEmerald lg:inline-flex"
              >
                Join Free
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
