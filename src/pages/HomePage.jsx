import { FeatureDirectory } from '../components/home/FeatureDirectory';
import { CricketNewsSection } from '../components/home/CricketNewsSection';
import { HeroMatchSection } from '../components/home/HeroMatchSection';
import { LandingHero } from '../components/home/LandingHero';
import { QuickPredictionsBanner } from '../components/home/QuickPredictionsBanner';
import { useHomeData } from '../hooks/useHomeData';

export function HomePage({ searchQuery = '' }) {
  const { featured, news, predictionHighlight } = useHomeData();

  return (
    <div className="space-y-10">
      <LandingHero />

      <FeatureDirectory />

      <HeroMatchSection
        match={featured.data}
        isLoading={featured.isLoading}
        error={featured.error}
        onRetry={featured.refetch}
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
