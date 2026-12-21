import { useCallback } from 'react';
import {
  fetchFeaturedMatch,
  fetchLiveMatches,
  fetchPredictionHighlight,
  fetchUpcomingMatches,
} from '../services/matchService';
import { fetchLatestNews } from '../services/newsService';
import { useAsyncData } from './useAsyncData';

export function useHomeData() {
  const featured = useAsyncData(fetchFeaturedMatch, []);
  const liveMatches = useAsyncData(fetchLiveMatches, []);
  const upcomingMatches = useAsyncData(fetchUpcomingMatches, []);
  const news = useAsyncData(({ signal }) => fetchLatestNews({ limit: 4, signal }), []);
  const predictionHighlight = useAsyncData(fetchPredictionHighlight, []);

  const refetchAll = useCallback(() => {
    featured.refetch();
    liveMatches.refetch();
    upcomingMatches.refetch();
    news.refetch();
    predictionHighlight.refetch();
  }, [featured, liveMatches, upcomingMatches, news, predictionHighlight]);

  return {
    featured,
    liveMatches,
    upcomingMatches,
    news,
    predictionHighlight,
    refetchAll,
  };
}
