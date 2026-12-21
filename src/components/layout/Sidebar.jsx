import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ChevronRight,
  LogIn,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import {
  ACCOUNT_NAV_ITEMS,
  ROUTES,
  SIDEBAR_NAV_ITEMS,
} from '../../constants/routes';
import { Badge } from '../common/Badge';
import { BrandLogo } from './Navbar';

const ICON_MAP = {
  Radio,
  Activity,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
  User,
  LogIn,
};

function SidebarContent({ onClose }) {
  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        {/* Mobile drawer header */}
        <div className="flex items-center justify-between lg:hidden">
          <BrandLogo />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111B2B] text-[#94A3B8] hover:text-[#F8FAFC]"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Main Navigation */}
        <div>
          <p className="mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8]/80">
            Broadcast Channels
          </p>
          <nav aria-label="Sidebar navigation" className="space-y-1">
            {SIDEBAR_NAV_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.icon] || Radio;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  end={item.path === ROUTES.HOME}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                      isActive
                        ? 'border border-[#22C55E]/30 bg-[#22C55E]/12 text-[#F8FAFC] shadow-sm'
                        : 'border border-transparent text-[#94A3B8] hover:bg-[#111B2B] hover:text-[#F8FAFC]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-3">
                        <Icon
                          className={`h-4 w-4 transition-colors ${
                            isActive
                              ? 'text-[#22C55E]'
                              : 'text-[#94A3B8] group-hover:text-[#F8FAFC]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                      {item.badge && (
                        <Badge
                          variant={
                            item.badge === 'LIVE'
                              ? 'live'
                              : item.badge === 'AI'
                                ? 'secondary'
                                : item.badge === 'HOT'
                                  ? 'primary'
                                  : 'neutral'
                          }
                          pulse={item.badge === 'LIVE'}
                          className="px-2 py-0 text-[10px]"
                        >
                          {item.badge}
                        </Badge>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Account Navigation */}
        <div>
          <p className="mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8]/80">
            Account & Stats
          </p>
          <nav aria-label="Account navigation" className="space-y-1">
            {ACCOUNT_NAV_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.icon] || User;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                      isActive
                        ? 'border border-[#22C55E]/30 bg-[#22C55E]/12 text-[#F8FAFC]'
                        : 'border border-transparent text-[#94A3B8] hover:bg-[#111B2B] hover:text-[#F8FAFC]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Broadcast AI & Match Spotlight Widget */}
      <div className="mt-6 space-y-3">
        <div className="rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-br from-[#8B5CF6]/15 via-[#111B2B] to-[#111B2B] p-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="text-[10px]">
              AI ANALYST
            </Badge>
            <Sparkles className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
          </div>
          <p className="mt-2.5 font-display text-sm font-semibold text-[#F8FAFC]">
            Ask Krikbuzz AI
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
            Instant pitch reports, matchup splits, and live win-probability insights.
          </p>
          <NavLink
            to={ROUTES.ASK_AI}
            onClick={onClose}
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#C4B5FD] hover:text-white"
          >
            Launch AI Studio
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </NavLink>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        aria-label="Desktop sidebar"
        className="hidden w-64 shrink-0 border-r border-slate-800/80 bg-[#080E19] lg:block"
      >
        <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          <SidebarContent onClose={undefined} />
        </div>
      </aside>

      {/* Mobile drawer sidebar */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              aria-label="Mobile navigation drawer"
              className="relative z-10 h-full w-72 border-r border-slate-800 bg-[#080E19] shadow-2xl"
            >
              <SidebarContent onClose={onClose} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
