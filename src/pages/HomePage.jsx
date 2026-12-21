import { RefreshCw } from 'lucide-react';
import { Button } from '../components/common/Button';
import { CricketNewsSection } from '../components/home/CricketNewsSection';
import { HeroMatchSection } from '../components/home/HeroMatchSection';
import { LiveMatchCards } from '../components/home/LiveMatchCards';
import { QuickPredictionsBanner } from '../components/home/QuickPredictionsBanner';
import { UpcomingMatches } from '../components/home/UpcomingMatches';
import { useHomeData } from '../hooks/useHomeData';

export function HomePage({ searchQuery = '' }) {
  const {
    featured,
    liveMatches,
    upcomingMatches,
    news,
    predictionHighlight,
    refetchAll,
  } = useHomeData();

  const isAnyLoading =
    featured.isLoading ||
    liveMatches.isLoading ||
    upcomingMatches.isLoading ||
    news.isLoading;

  return (
    <div className="space-y-8">
      {/* Broadcast header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
            Live Broadcast Feed
          </p>
          <p className="text-sm text-[#94A3B8]">
            Real-time scores, AI win probability, and interactive fan arenas
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={refetchAll}
          disabled={isAnyLoading}
          aria-label="Refresh home broadcast feeds"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isAnyLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Sync Feed</span>
        </Button>
      </div>

      {/* Featured Live Match Hero */}
      <HeroMatchSection
        match={featured.data}
        isLoading={featured.isLoading}
        error={featured.error}
        onRetry={featured.refetch}
      />

      {/* Live Match Cards */}
      <LiveMatchCards
        matches={liveMatches.data}
        isLoading={liveMatches.isLoading}
        error={liveMatches.error}
        onRetry={liveMatches.refetch}
        searchQuery={searchQuery}
      />

      {/* Quick Navigation to Predictions */}
      <QuickPredictionsBanner
        highlight={predictionHighlight.data}
        isLoading={predictionHighlight.isLoading}
      />

      {/* Upcoming Matches */}
      <UpcomingMatches
        matches={upcomingMatches.data}
        isLoading={upcomingMatches.isLoading}
        error={upcomingMatches.error}
        onRetry={upcomingMatches.refetch}
      />

      {/* Latest Cricket News */}
      <CricketNewsSection
        articles={news.data}
        isLoading={news.isLoading}
        error={news.error}
        onRetry={news.refetch}
        searchQuery={searchQuery}
      />
    </div>
  );
}
