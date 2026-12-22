import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ChevronRight,
  Compass,
  LogIn,
  LogOut,
  MessageSquare,
  Radio,
  Search,
  Sparkles,
  Target,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ACCOUNT_NAV_ITEMS,
  ROUTES,
  SIDEBAR_NAV_ITEMS,
} from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { Badge } from '../common/Badge';
import { BrandLogo } from './Navbar';

const ICON_MAP = {
  Compass,
  Radio,
  Activity,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
  User,
  LogIn,
};

const TONE_ACTIVE = {
  emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  coral: 'bg-rose-50 border-rose-200 text-rose-900',
  ocean: 'bg-sky-50 border-sky-200 text-sky-900',
  teal: 'bg-teal-50 border-teal-200 text-teal-900',
  amber: 'bg-amber-50 border-amber-200 text-amber-900',
  rose: 'bg-pink-50 border-pink-200 text-pink-900',
  violet: 'bg-violet-50 border-violet-200 text-violet-900',
};

const TONE_ICON = {
  emerald: 'text-emerald-600 bg-emerald-100/80',
  coral: 'text-rose-600 bg-rose-100/80',
  ocean: 'text-sky-600 bg-sky-100/80',
  teal: 'text-teal-600 bg-teal-100/80',
  amber: 'text-amber-600 bg-amber-100/80',
  rose: 'text-pink-600 bg-pink-100/80',
  violet: 'text-violet-600 bg-violet-100/80',
};

function SidebarContent({
  onClose,
  onNavigate,
  showLogo = false,
  liveCount = null,
  onSearch,
  searchQuery = '',
}) {
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useAuth();

  const handleMobileSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(ROUTES.LIVE);
      onNavigate?.();
    }
  };

  const handleLogout = async () => {
    await logout();
    onNavigate?.();
    navigate(ROUTES.LOGIN);
  };

  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          {showLogo ? (
            <BrandLogo />
          ) : (
            <span className="text-xs font-bold uppercase tracking-widest text-[#475569]">
              Navigation
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#475569] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            aria-label="Close sidebar"
            title="Close sidebar"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {showLogo && (
          <form
            onSubmit={handleMobileSearchSubmit}
            className="relative md:hidden"
            role="search"
          >
            <label htmlFor="mobile-match-search" className="sr-only">
              Search matches, teams, or news
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="mobile-match-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearch?.(e.target.value)}
              placeholder="Search teams or matches..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-[#F4F7FB] pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus:outline-none"
            />
          </form>
        )}

        <div>
          <p className="mb-2.5 px-2.5 text-[11px] font-bold uppercase tracking-widest text-[#64748B]">
            Platform Features
          </p>
          <nav aria-label="Sidebar navigation" className="space-y-1">
            {SIDEBAR_NAV_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.icon] || Radio;
              const activeStyle = TONE_ACTIVE[item.tone] || TONE_ACTIVE.emerald;
              const iconStyle = TONE_ICON[item.tone] || TONE_ICON.emerald;
              const resolvedBadge =
                item.id === 'live' && liveCount !== null
                  ? `${liveCount} LIVE`
                  : item.badge;

              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  end={item.path === ROUTES.HOME}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `group flex items-center justify-between rounded-xl border px-2.5 py-2 text-sm font-medium transition-all ${
                      isActive
                        ? `${activeStyle} shadow-sm font-semibold`
                        : 'border-transparent text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                            isActive
                              ? iconStyle
                              : 'bg-slate-100 text-[#64748B] group-hover:text-[#0F172A]'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span>{item.label}</span>
                      </span>
                      {resolvedBadge && (
                        <Badge
                          variant={
                            item.tone === 'coral'
                              ? 'live'
                              : item.tone === 'violet'
                                ? 'secondary'
                                : item.tone === 'ocean'
                                  ? 'ocean'
                                  : 'primary'
                          }
                          pulse={item.tone === 'coral'}
                          className="px-2 py-0 text-[10px]"
                        >
                          {resolvedBadge}
                        </Badge>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div>
          <p className="mb-2.5 px-2.5 text-[11px] font-bold uppercase tracking-widest text-[#64748B]">
            Account & Progress
          </p>
          <nav aria-label="Account navigation" className="space-y-1">
            {ACCOUNT_NAV_ITEMS.filter((item) =>
              isAuthenticated ? item.id !== 'login' : true
            ).map((item) => {
              const Icon = ICON_MAP[item.icon] || User;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-sm font-medium transition-all ${
                      isActive
                        ? 'border-sky-200 bg-sky-50 font-semibold text-sky-900'
                        : 'border-transparent text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]'
                    }`
                  }
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[#64748B]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            {isAuthenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-sm font-medium text-rose-600 transition-all hover:bg-rose-50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100 text-rose-600">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Sign Out</span>
              </button>
            )}
          </nav>
        </div>
      </div>

      <div className="mt-6">
        <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-br from-violet-50 via-sky-50/70 to-emerald-50/60 p-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="text-[10px]">
              AI ANALYST
            </Badge>
            <Sparkles className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
          </div>
          <p className="mt-2.5 font-display text-sm font-bold text-[#0F172A]">
            Ask{' '}
            <span className="editorial-italic text-base text-[#7C3AED]">
              Krikbuzz AI
            </span>
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#475569]">
            Instant pitch telemetry, batter matchups, and over-by-over tactical
            briefs.
          </p>
          <NavLink
            to={ROUTES.ASK_AI}
            onClick={onNavigate}
            className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED] hover:text-[#5B21B6]"
          >
            Open AI Studio
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </NavLink>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({
  isDesktopOpen,
  isMobileOpen,
  onCloseDesktop,
  onCloseMobile,
  liveCount = null,
  onSearch,
  searchQuery = '',
}) {
  return (
    <>
      <AnimatePresence initial={false}>
        {isDesktopOpen && (
          <motion.aside
            key="desktop-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Desktop sidebar"
            className="hidden shrink-0 overflow-hidden border-r border-slate-200/85 bg-white/90 backdrop-blur-md lg:block"
          >
            <div className="sticky top-16 h-[calc(100vh-4rem)] w-64 overflow-y-auto">
              <SidebarContent
                onClose={onCloseDesktop}
                liveCount={liveCount}
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -288 }}
              animate={{ x: 0 }}
              exit={{ x: -288 }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              aria-label="Mobile navigation drawer"
              className="relative z-10 h-full w-72 overflow-y-auto border-r border-slate-200 bg-white shadow-2xl"
            >
              <SidebarContent
                showLogo
                onClose={onCloseMobile}
                onNavigate={onCloseMobile}
                liveCount={liveCount}
                onSearch={onSearch}
                searchQuery={searchQuery}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
