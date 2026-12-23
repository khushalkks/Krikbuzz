import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { LiveStatusBadge } from '../components/common/LiveStatusBadge';
import { LiveMatchCards } from '../components/home/LiveMatchCards';
import { UpcomingMatches } from '../components/home/UpcomingMatches';
import { useHomeData } from '../hooks/useHomeData';
import { useLiveSocket } from '../hooks/useLiveSocket';
import { applyLiveEventToMatchCard } from '../services/matchService';

export function LiveMatchesPage({ searchQuery = '' }) {
  const { liveMatches, upcomingMatches, refetchAll } = useHomeData();
  const isLoading = liveMatches.isLoading || upcomingMatches.isLoading;
  const [liveOverrides, setLiveOverrides] = useState({});

  const fetchedLiveRef = useRef(liveMatches.data);
  useEffect(() => {
    fetchedLiveRef.current = liveMatches.data;
  }, [liveMatches.data]);

  const liveMatchIds = useMemo(
    () => (liveMatches.data || []).map((m) => m.id).filter(Boolean),
    [liveMatches.data]
  );

  const handleMatchEvent = useCallback((event) => {
    const mId = event?.matchId ? String(event.matchId) : null;
    if (!mId) return;
    setLiveOverrides((prev) => {
      const current =
        prev[mId] ||
        (fetchedLiveRef.current || []).find((m) => String(m.id) === mId);
      if (!current) return prev;
      const updated = applyLiveEventToMatchCard(current, event);
      return { ...prev, [mId]: updated };
    });
  }, []);

  const { status: socketStatus } = useLiveSocket({
    matchIds: liveMatchIds,
    autoConnect: liveMatchIds.length > 0,
    onEvent: handleMatchEvent,
  });

  const mergedLiveMatches = useMemo(
    () =>
      (liveMatches.data || []).map(
        (m) => liveOverrides[String(m.id)] || m
      ),
    [liveMatches.data, liveOverrides]
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-gradient-to-r from-rose-50/70 via-white to-sky-50/70 p-6 shadow-soft">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge variant="live" pulse>
              Live Scores Hub
            </Badge>
            <LiveStatusBadge status={socketStatus} />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Every Match,{' '}
            <span className="editorial-italic text-3xl text-[#E11D48] sm:text-4xl">
              Live & Upcoming
            </span>
          </h1>
          <p className="text-sm text-[#475569]">
            Filter active scoreboards by T20, ODI, or Test format and monitor
            upcoming series start times.
          </p>
        </div>

        <Button
          variant="outline"
          size="md"
          onClick={refetchAll}
          disabled={isLoading}
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh Scores
        </Button>
      </header>

      <LiveMatchCards
        matches={mergedLiveMatches}
        isLoading={liveMatches.isLoading}
        error={liveMatches.error}
        onRetry={liveMatches.refetch}
        searchQuery={searchQuery}
      />

      <UpcomingMatches
        matches={upcomingMatches.data}
        isLoading={upcomingMatches.isLoading}
        error={upcomingMatches.error}
        onRetry={upcomingMatches.refetch}
        searchQuery={searchQuery}
      />
    </div>
  );
}
