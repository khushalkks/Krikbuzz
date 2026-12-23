import { useCallback, useEffect, useRef, useState } from 'react';
import { FeatureDirectory } from '../components/home/FeatureDirectory';
import { CricketNewsSection } from '../components/home/CricketNewsSection';
import { HeroMatchSection } from '../components/home/HeroMatchSection';
import { LandingHero } from '../components/home/LandingHero';
import { QuickPredictionsBanner } from '../components/home/QuickPredictionsBanner';
import { useHomeData } from '../hooks/useHomeData';
import { useLiveSocket } from '../hooks/useLiveSocket';
import { applyLiveEventToMatchCard } from '../services/matchService';

export function HomePage({ searchQuery = '' }) {
  const { featured, news, predictionHighlight } = useHomeData();
  const [liveHero, setLiveHero] = useState({ id: null, data: null });

  const featuredRef = useRef(featured.data);
  useEffect(() => {
    featuredRef.current = featured.data;
  }, [featured.data]);
  const featuredId = featured.data?.id ? String(featured.data.id) : null;

  const handleFeaturedEvent = useCallback(
    (event) => {
      if (!featuredId) return;
      setLiveHero((prev) => {
        const base =
          prev.id === featuredId && prev.data ? prev.data : featuredRef.current;
        if (!base) return prev;
        return {
          id: featuredId,
          data: applyLiveEventToMatchCard(base, event),
        };
      });
    },
    [featuredId]
  );

  const { status: socketStatus } = useLiveSocket({
    matchId: featuredId,
    autoConnect: Boolean(featuredId),
    onEvent: handleFeaturedEvent,
  });

  const activeFeatured =
    liveHero.id === featuredId && liveHero.data ? liveHero.data : featured.data;

  return (
    <div className="space-y-10">
      <LandingHero />

      <FeatureDirectory />

      <HeroMatchSection
        match={activeFeatured}
        isLoading={featured.isLoading}
        error={featured.error}
        onRetry={featured.refetch}
        socketStatus={socketStatus}
      />

      <QuickPredictionsBanner
        highlight={predictionHighlight.data}
        isLoading={predictionHighlight.isLoading}
      />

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
