import { Activity } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { AnalyticsTab } from '../components/match-centre/AnalyticsTab';
import { CommentaryTab } from '../components/match-centre/CommentaryTab';
import { OverviewTab } from '../components/match-centre/OverviewTab';
import { ScoreboardHeader } from '../components/match-centre/ScoreboardHeader';
import { ScorecardTab } from '../components/match-centre/ScorecardTab';
import { ROUTES } from '../constants/routes';
import { useAsyncData } from '../hooks/useAsyncData';
import { useLiveSocket } from '../hooks/useLiveSocket';
import {
  applyLiveEventToMatchCentre,
  fetchMatchCentreData,
} from '../services/matchService';

const MATCH_TABS = ['Overview', 'Scorecard', 'Commentary', 'Analytics'];

export function MatchCentrePage() {
  const { matchId = 'ind-aus-t20-live' } = useParams();
  const [activeTab, setActiveTab] = useState('Overview');
  const [liveState, setLiveState] = useState({ matchId: null, data: null });

  const { data: fetchedData, isLoading, error, refetch } = useAsyncData(
    ({ signal }) => fetchMatchCentreData(matchId, { signal }),
    [matchId]
  );

  const fetchedDataRef = useRef(fetchedData);
  useEffect(() => {
    fetchedDataRef.current = fetchedData;
  }, [fetchedData]);

  const handleLiveEvent = useCallback(
    (event) => {
      setLiveState((prev) => {
        const base =
          prev.matchId === matchId && prev.data
            ? prev.data
            : fetchedDataRef.current;
        const next = applyLiveEventToMatchCentre(base, event);
        return next ? { matchId, data: next } : prev;
      });
    },
    [matchId]
  );

  const { status: socketStatus } = useLiveSocket({
    matchId,
    autoConnect: true,
    onEvent: handleLiveEvent,
  });

  const data =
    liveState.matchId === matchId && liveState.data
      ? liveState.data
      : fetchedData;

  if (isLoading) {
    return <HeroSkeleton />;
  }

  if (error) {
    return (
      <ErrorState
        title="Match Centre feed unavailable"
        message={error.message}
        onRetry={refetch}
      />
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={Activity}
        title="Match fixture not found"
        description={`No live match telemetry found for "${matchId}".`}
        action={
          <Button to={ROUTES.LIVE} variant="primary" size="md">
            Browse Live Matches
          </Button>
        }
      />
    );
  }

  const { match, details } = data;

  return (
    <div className="space-y-6">
      <ScoreboardHeader match={match} socketStatus={socketStatus} />

      <div
        role="tablist"
        aria-label="Match Centre sections"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
      >
        {MATCH_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                active
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {activeTab === 'Overview' && (
        <OverviewTab match={match} details={details} />
      )}
      {activeTab === 'Scorecard' && <ScorecardTab details={details} />}
      {activeTab === 'Commentary' && (
        <CommentaryTab commentary={details.commentary} />
      )}
      {activeTab === 'Analytics' && (
        <AnalyticsTab match={match} overAnalytics={details.overAnalytics} />
      )}
    </div>
  );
}
