import { Activity, MessageSquare, Radio, Sparkles, Target } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useLiveSocket } from '../../hooks/useLiveSocket';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

const CURRENT_YEAR = new Date().getFullYear();

const MOBILE_TABS = [
  { label: 'Home', to: ROUTES.HOME, icon: Radio },
  { label: 'Match', to: ROUTES.MATCH_CENTRE_DEFAULT, icon: Activity },
  { label: 'Predict', to: ROUTES.PREDICTIONS, icon: Target },
  { label: 'Fans', to: ROUTES.FAN_ZONE, icon: MessageSquare },
  { label: 'Ask AI', to: ROUTES.ASK_AI, icon: Sparkles },
];

export function AppLayout({ children, onSearch }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { status: socketStatus } = useLiveSocket({
    channel: 'broadcast',
    autoConnect: true,
  });

  return (
    <div className="min-h-screen bg-[#080E19] text-[#F8FAFC] flex flex-col">
      <Navbar
        onToggleSidebar={() => setSidebarOpen(true)}
        socketStatus={socketStatus}
        onSearch={onSearch}
      />

      <div className="flex flex-1">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex min-w-0 flex-1 flex-col bg-broadcast-grid bg-[length:28px_28px]">
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
            {children}
          </main>

          <footer className="hidden border-t border-slate-800/80 bg-[#080E19]/90 px-6 py-5 text-xs text-[#94A3B8] lg:block">
            <div className="mx-auto flex max-w-7xl items-center justify-between">
              <p>
                © {CURRENT_YEAR} Krikbuzz Live • Broadcast-Grade
                Cricket Intelligence
              </p>
              <div className="flex items-center gap-5">
                <NavLink to={ROUTES.MATCH_CENTRE_DEFAULT} className="hover:text-[#F8FAFC]">
                  Match Centre
                </NavLink>
                <NavLink to={ROUTES.PREDICTIONS} className="hover:text-[#F8FAFC]">
                  Predictions
                </NavLink>
                <NavLink to={ROUTES.LEADERBOARD} className="hover:text-[#F8FAFC]">
                  Leaderboard
                </NavLink>
                <NavLink to={ROUTES.ASK_AI} className="hover:text-[#F8FAFC]">
                  Ask AI
                </NavLink>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800/90 bg-[#080E19]/95 backdrop-blur-lg lg:hidden"
      >
        <div className="grid grid-cols-5">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === ROUTES.HOME}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-[#22C55E]' : 'text-[#94A3B8]'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
