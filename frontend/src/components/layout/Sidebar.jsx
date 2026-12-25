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
  emerald:
    'bg-gradient-to-r from-emerald-50/95 via-white to-teal-50/60 border-emerald-200/90 text-[#064E3B] shadow-soft',
  coral:
    'bg-gradient-to-r from-rose-50/95 via-white to-pink-50/60 border-rose-200/90 text-[#881337] shadow-soft',
  ocean:
    'bg-gradient-to-r from-sky-50/95 via-white to-cyan-50/60 border-sky-200/90 text-[#0C4A6E] shadow-soft',
  teal:
    'bg-gradient-to-r from-teal-50/95 via-white to-emerald-50/60 border-teal-200/90 text-[#134E4A] shadow-soft',
  amber:
    'bg-gradient-to-r from-amber-50/95 via-white to-orange-50/60 border-amber-200/90 text-[#78350F] shadow-soft',
  rose:
    'bg-gradient-to-r from-pink-50/95 via-white to-rose-50/60 border-pink-200/90 text-[#831843] shadow-soft',
  violet:
    'bg-gradient-to-r from-violet-50/95 via-white to-indigo-50/60 border-violet-200/90 text-[#4C1D95] shadow-soft',
};

const TONE_ICON_ACTIVE = {
  emerald: 'bg-gradient-to-br from-[#16A34A] to-[#0D9488] text-white shadow-glowEmerald',
  coral: 'bg-gradient-to-br from-[#E11D48] to-[#F43F5E] text-white shadow-sm',
  ocean: 'bg-gradient-to-br from-[#0284C7] to-[#0EA5E9] text-white shadow-sm',
  teal: 'bg-gradient-to-br from-[#0D9488] to-[#14B8A6] text-white shadow-sm',
  amber: 'bg-gradient-to-br from-[#D97706] to-[#F59E0B] text-white shadow-sm',
  rose: 'bg-gradient-to-br from-[#DB2777] to-[#EC4899] text-white shadow-sm',
  violet: 'bg-gradient-to-br from-[#7C3AED] to-[#6366F1] text-white shadow-glowViolet',
};

const TONE_ACCENT_BAR = {
  emerald: 'bg-[#16A34A]',
  coral: 'bg-[#E11D48]',
  ocean: 'bg-[#0284C7]',
  teal: 'bg-[#0D9488]',
  amber: 'bg-[#D97706]',
  rose: 'bg-[#DB2777]',
  violet: 'bg-[#7C3AED]',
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
  const { user, isAuthenticated, logout } = useAuth();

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
        {/* Top Deck Header + Close Button */}
        <div className="flex items-center justify-between border-b border-slate-200/75 pb-3.5">
          {showLogo ? (
            <BrandLogo />
          ) : (
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#16A34A] ring-4 ring-emerald-100" />
              <span className="font-display text-xs font-extrabold uppercase tracking-[0.18em] text-[#334155]">
                Studio Deck
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#475569] shadow-sm transition-all duration-200 hover:rotate-90 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            aria-label="Close sidebar"
            title="Close sidebar"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mobile Search Bar */}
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
              className="h-10 w-full rounded-full border border-slate-200 bg-[#F6F9FE] pl-9 pr-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus:outline-none"
            />
          </form>
        )}

        {/* Quick User Spotlight Pill when authenticated */}
        {isAuthenticated && user && (
          <NavLink
            to={ROUTES.PROFILE}
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/85 via-white to-sky-50/75 p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-soft"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#16A34A] to-[#0284C7] font-display text-sm font-extrabold text-white shadow-sm">
              {(user.name || 'F').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-display text-xs font-bold text-[#0F172A]">
                {user.name || 'Cricket Fan'}
              </p>
              <p className="truncate text-[11px] font-medium text-[#15803D]">
                {user.points ?? 0} pts • {user.favoriteTeam || 'Fan Arena'}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
          </NavLink>
        )}

        {/* Main Features */}
        <div>
          <p className="mb-2 px-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#64748B]">
            Broadcast Arena
          </p>
          <nav aria-label="Sidebar navigation" className="space-y-1.5">
            {SIDEBAR_NAV_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.icon] || Radio;
              const activeStyle = TONE_ACTIVE[item.tone] || TONE_ACTIVE.emerald;
              const activeIconStyle =
                TONE_ICON_ACTIVE[item.tone] || TONE_ICON_ACTIVE.emerald;
              const accentBar = TONE_ACCENT_BAR[item.tone] || TONE_ACCENT_BAR.emerald;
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
                    `group relative flex items-center justify-between rounded-2xl border px-2.5 py-2 text-[13.5px] font-medium transition-all duration-200 ${
                      isActive
                        ? `${activeStyle} font-semibold`
                        : 'border-transparent text-[#475569] hover:translate-x-0.5 hover:border-slate-200/70 hover:bg-white/90 hover:text-[#0F172A] hover:shadow-sm'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span
                          className={`absolute left-1 top-2.5 bottom-2.5 w-1 rounded-full ${accentBar}`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="flex items-center gap-2.5 pl-1">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-200 ${
                            isActive
                              ? activeIconStyle
                              : 'bg-slate-100/90 text-[#64748B] group-hover:bg-white group-hover:text-[#0F172A] group-hover:shadow-sm'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="truncate">{item.label}</span>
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
                          className="shrink-0 px-2 py-0.5 text-[10px]"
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

        {/* Account Section */}
        <div>
          <p className="mb-2 px-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#64748B]">
            Account &amp; Progress
          </p>
          <nav aria-label="Account navigation" className="space-y-1.5">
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
                    `group flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-[13.5px] font-medium transition-all duration-200 ${
                      isActive
                        ? 'border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-cyan-50/60 font-semibold text-[#0C4A6E] shadow-soft'
                        : 'border-transparent text-[#475569] hover:translate-x-0.5 hover:border-slate-200/70 hover:bg-white/90 hover:text-[#0F172A]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                          isActive
                            ? 'bg-gradient-to-br from-[#0284C7] to-[#0EA5E9] text-white shadow-sm'
                            : 'bg-slate-100/90 text-[#64748B] group-hover:bg-white group-hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}

            {isAuthenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className="group flex w-full items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2 text-[13.5px] font-medium text-rose-600 transition-all hover:border-rose-200/70 hover:bg-rose-50/80"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100/80 text-rose-600 transition-transform group-hover:scale-105">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Sign Out</span>
              </button>
            )}
          </nav>
        </div>
      </div>

      {/* Bottom AI Studio Spotlight Card */}
      <div className="mt-6">
        <div className="relative overflow-hidden rounded-2xl border border-violet-200/90 bg-gradient-to-br from-violet-100/75 via-sky-50/85 to-emerald-50/80 p-4 shadow-soft">
          <div
            className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-violet-300/30 blur-2xl"
            aria-hidden="true"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <Badge variant="secondary" className="text-[10px] shadow-sm">
                AI ANALYST
              </Badge>
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-white/90 text-[#7C3AED] shadow-sm">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2.5 font-display text-sm font-extrabold text-[#0F172A]">
              Ask{' '}
              <span className="editorial-italic text-lg text-[#7C3AED]">
                Krikbuzz AI
              </span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Voice or text Q&amp;A grounded directly in live scoreboard data.
            </p>
            <NavLink
              to={ROUTES.ASK_AI}
              onClick={onNavigate}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6366F1] px-3 py-2 text-xs font-bold text-white shadow-glowViolet transition hover:brightness-105"
            >
              <span>Open AI Studio</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </NavLink>
          </div>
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
            animate={{ width: 272, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Desktop sidebar"
            className="hidden shrink-0 overflow-hidden border-r border-slate-200/80 bg-gradient-to-b from-white/95 via-[#F8FBFF]/95 to-[#F5F3FF]/65 backdrop-blur-2xl lg:block"
          >
            <div className="sticky top-[4.15rem] h-[calc(100vh-4.15rem)] w-[272px] overflow-y-auto">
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
              className="relative z-10 h-full w-72 overflow-y-auto border-r border-slate-200/90 bg-gradient-to-b from-white via-[#F8FBFF] to-[#F5F3FF]/75 shadow-2xl"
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
