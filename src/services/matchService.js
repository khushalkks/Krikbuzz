import { apiRequest, isBackendConfigured } from './apiClient';
import {
  MOCK_FEATURED_MATCH,
  MOCK_LIVE_MATCHES,
  MOCK_MATCH_DETAILS_BY_ID,
  MOCK_PREDICTION_HIGHLIGHT,
  MOCK_UPCOMING_MATCHES,
} from './mockData';
import { delayWithSignal } from './serviceUtils';

export async function fetchFeaturedMatch({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/matches/featured', { signal });
  }
  await delayWithSignal(160, signal);
  return structuredClone(MOCK_FEATURED_MATCH);
}

export async function fetchLiveMatches({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/matches/live', { signal });
  }
  await delayWithSignal(180, signal);
  return structuredClone(MOCK_LIVE_MATCHES);
}

export async function fetchUpcomingMatches({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/matches/upcoming', { signal });
  }
  await delayWithSignal(200, signal);
  return structuredClone(MOCK_UPCOMING_MATCHES);
}

export async function fetchPredictionHighlight({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/predictions/highlight', { signal });
  }
  await delayWithSignal(150, signal);
  return structuredClone(MOCK_PREDICTION_HIGHLIGHT);
}

export async function fetchMatchCentreData(matchId, { signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest(`/matches/${encodeURIComponent(matchId)}/centre`, {
      signal,
    });
  }
  await delayWithSignal(180, signal);

  const match =
    MOCK_FEATURED_MATCH.id === matchId
      ? MOCK_FEATURED_MATCH
      : MOCK_LIVE_MATCHES.find((m) => m.id === matchId) || null;

  if (!match) {
    return null;
  }

  const details =
    MOCK_MATCH_DETAILS_BY_ID[match.id] ||
    MOCK_MATCH_DETAILS_BY_ID[MOCK_FEATURED_MATCH.id];

  return {
    match: structuredClone(match),
    details: structuredClone(details),
  };
}
