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
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

export function BrandLogo() {
  return (
    <Link
      to={ROUTES.HOME}
      className="group flex items-center gap-2.5 focus-visible:outline-none"
      aria-label="Krikbuzz Live Home"
    >
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#16A34A] via-[#0D9488] to-[#0284C7] shadow-sm transition-transform duration-200 group-hover:scale-105">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-white"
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
          className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#7C3AED]"
          aria-hidden="true"
        />
      </div>
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-1.5">
          <span className="font-display text-lg font-extrabold tracking-tight text-[#0F172A]">
            Krikbuzz
          </span>
          <span className="editorial-italic rounded-md bg-gradient-to-r from-emerald-50 to-sky-50 px-1.5 py-0.5 text-sm text-[#16A34A] border border-emerald-200/80">
            Live
          </span>
        </div>
        <span className="text-[10px] font-semibold tracking-widest text-[#64748B]">
          CRICKET STUDIO
        </span>
      </div>
    </Link>
  );
}

export function Navbar({
  onToggleSidebar,
  isDesktopSidebarOpen = true,
  isMobileSidebarOpen = false,
  socketStatus = 'standby',
  onSearch,
  searchQuery = '',
}) {
  const navigate = useNavigate();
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

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/85 bg-white/90 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-slate-100"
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
          className="hidden items-center gap-1 xl:flex"
        >
          {[
            { label: 'Overview', to: ROUTES.HOME },
            { label: 'Live Hub', to: ROUTES.LIVE },
            { label: 'Match Centre', to: ROUTES.MATCH_CENTRE_DEFAULT },
            { label: 'Predictions', to: ROUTES.PREDICTIONS },
            { label: 'Leaderboard', to: ROUTES.LEADERBOARD },
            { label: 'Fan Zone', to: ROUTES.FAN_ZONE },
          ].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === ROUTES.HOME}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-[#16A34A] font-semibold'
                    : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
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
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="global-match-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearch?.(e.target.value)}
              placeholder="Search teams or matches..."
              className="h-9 w-48 rounded-xl border border-slate-200 bg-[#F4F7FB] pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus:outline-none lg:w-56"
            />
          </form>

          <div className="hidden items-center sm:flex">
            <Badge
              variant={socketStatus === 'connected' ? 'primary' : 'ocean'}
              className="gap-1.5 py-1"
            >
              <Wifi className="h-3 w-3" aria-hidden="true" />
              <span>
                {socketStatus === 'connected' ? 'WS Live' : 'Live Sync'}
              </span>
            </Badge>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(ROUTES.ASK_AI)}
            className="hidden sm:inline-flex"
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
                className="gap-1.5"
              >
                <User className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {user?.name?.split(' ')[0] || 'Profile'}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <Button
              to={ROUTES.LOGIN}
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign In</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
