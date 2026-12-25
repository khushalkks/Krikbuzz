import {
  Activity,
  Compass,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useLiveSocket } from '../../hooks/useLiveSocket';
import { fetchLiveMatches } from '../../services/matchService';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

const CURRENT_YEAR = new Date().getFullYear();

const MOBILE_TABS = [
  { label: 'Overview', to: ROUTES.HOME, icon: Compass },
  { label: 'Live', to: ROUTES.LIVE, icon: Radio },
  { label: 'Match', to: ROUTES.MATCH_CENTRE_DEFAULT, icon: Activity },
  { label: 'Predict', to: ROUTES.PREDICTIONS, icon: Target },
  { label: 'Fans', to: ROUTES.FAN_ZONE, icon: MessageSquare },
  { label: 'Ask AI', to: ROUTES.ASK_AI, icon: Sparkles },
];

export function AppLayout({ children, onSearch, searchQuery = '' }) {
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const { status: socketStatus } = useLiveSocket({
    channel: 'broadcast',
    autoConnect: true,
  });

  const { data: liveMatches } = useAsyncData(fetchLiveMatches, []);
  const liveCount = Array.isArray(liveMatches) ? liveMatches.length : null;

  const handleToggleSidebar = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F9FE] text-[#0F172A] flex flex-col">
      <Navbar
        onToggleSidebar={handleToggleSidebar}
        isDesktopSidebarOpen={desktopSidebarOpen}
        isMobileSidebarOpen={mobileSidebarOpen}
        socketStatus={socketStatus}
        onSearch={onSearch}
        searchQuery={searchQuery}
      />

      <div className="flex flex-1">
        <Sidebar
          isDesktopOpen={desktopSidebarOpen}
          isMobileOpen={mobileSidebarOpen}
          onCloseDesktop={() => setDesktopSidebarOpen(false)}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          liveCount={liveCount}
          onSearch={onSearch}
          searchQuery={searchQuery}
        />

        <div className="flex min-w-0 flex-1 flex-col bg-daylight-mesh transition-all duration-200">
          <main
            className={`w-full flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-12 transition-all duration-200 ${
              desktopSidebarOpen
                ? 'mx-auto max-w-7xl lg:px-8'
                : 'max-w-none lg:px-10'
            }`}
          >
            {children}
          </main>

          <footer className="hidden border-t border-slate-200/80 bg-white/80 px-6 py-5 text-xs text-[#475569] lg:block">
            <div
              className={`flex w-full items-center justify-between transition-all duration-200 ${
                desktopSidebarOpen ? 'mx-auto max-w-7xl' : 'max-w-none px-4'
              }`}
            >
              <p>
                © {CURRENT_YEAR}{' '}
                <strong className="text-[#0F172A]">Krikbuzz Live</strong> •{' '}
                <span className="editorial-italic text-sm text-[#16A34A]">
                  Real-Time Cricket Intelligence & Fan Arena
                </span>
              </p>
              <div className="flex items-center gap-5 font-medium">
                <NavLink to={ROUTES.LIVE} className="hover:text-[#0F172A]">
                  Live Hub
                </NavLink>
                <NavLink
                  to={ROUTES.MATCH_CENTRE_DEFAULT}
                  className="hover:text-[#0F172A]"
                >
                  Match Centre
                </NavLink>
                <NavLink
                  to={ROUTES.PREDICTIONS}
                  className="hover:text-[#0F172A]"
                >
                  Predictions
                </NavLink>
                <NavLink
                  to={ROUTES.LEADERBOARD}
                  className="hover:text-[#0F172A]"
                >
                  Leaderboard
                </NavLink>
                <NavLink to={ROUTES.ASK_AI} className="hover:text-[#0F172A]">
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
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-lg lg:hidden"
      >
        <div className="grid grid-cols-6">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === ROUTES.HOME}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors ${
                    isActive
                      ? 'text-[#16A34A] font-semibold'
                      : 'text-[#64748B]'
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
