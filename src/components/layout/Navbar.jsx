import { Menu, Search, Sparkles, User, Wifi } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

export function BrandLogo() {
  return (
    <Link
      to={ROUTES.HOME}
      className="group flex items-center gap-2.5 focus-visible:outline-none"
      aria-label="Krikbuzz Live Home"
    >
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#22C55E] to-[#15803D] shadow-glowPrimary transition-transform duration-200 group-hover:scale-105">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-[#04120A]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M7.5 6.5c2.2 3.2 2.2 7.8 0 11" />
          <path d="M16.5 6.5c-2.2 3.2-2.2 7.8 0 11" />
        </svg>
        <span
          className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[#080E19] bg-[#8B5CF6]"
          aria-hidden="true"
        />
      </div>
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-1.5">
          <span className="font-display text-lg font-bold tracking-tight text-[#F8FAFC]">
            Krikbuzz
          </span>
          <span className="rounded bg-[#22C55E]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#22C55E]">
            Live
          </span>
        </div>
        <span className="text-[10px] font-medium tracking-wide text-[#94A3B8]">
          BROADCAST CENTRE
        </span>
      </div>
    </Link>
  );
}

export function Navbar({ onToggleSidebar, socketStatus = 'standby', onSearch }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(query.trim());
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#080E19]/90 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#111B2B] text-[#F8FAFC] transition-colors hover:border-slate-700 hover:bg-[#17243A] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <BrandLogo />
        </div>

        {/* Desktop quick links */}
        <nav
          aria-label="Primary quick links"
          className="hidden items-center gap-1 xl:flex"
        >
          {[
            { label: 'Home', to: ROUTES.HOME },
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
                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                    : 'text-[#94A3B8] hover:bg-slate-800/60 hover:text-[#F8FAFC]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Search + Right actions */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <form
            onSubmit={handleSearchSubmit}
            className="relative hidden md:block"
            role="search"
          >
            <label htmlFor="global-match-search" className="sr-only">
              Search matches, teams, or news
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              id="global-match-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (onSearch) onSearch(e.target.value);
              }}
              placeholder="Filter matches or news..."
              className="h-9 w-56 rounded-xl border border-slate-800 bg-[#111B2B] pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/75 focus:border-[#22C55E]/60 focus:outline-none lg:w-64"
            />
          </form>

          <div className="hidden items-center sm:flex">
            <Badge
              variant={socketStatus === 'connected' ? 'primary' : 'neutral'}
              className="gap-1.5 py-1"
            >
              <Wifi className="h-3 w-3" aria-hidden="true" />
              <span>
                {socketStatus === 'connected' ? 'WS Live' : 'Feed Sync'}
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

          <Button
            to={ROUTES.LOGIN}
            variant="outline"
            size="sm"
            className="gap-1.5"
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign In</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
