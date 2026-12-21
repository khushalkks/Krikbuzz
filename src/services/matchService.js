import { apiRequest, isBackendConfigured } from './apiClient';
import {
  MOCK_FEATURED_MATCH,
  MOCK_LIVE_MATCHES,
  MOCK_MATCH_CENTRE_DETAIL,
  MOCK_PREDICTION_HIGHLIGHT,
  MOCK_UPCOMING_MATCHES,
} from './mockData';

function delayWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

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
    return apiRequest(`/matches/${encodeURIComponent(matchId)}/centre`, { signal });
  }
  await delayWithSignal(200, signal);

  const baseMatch =
    MOCK_FEATURED_MATCH.id === matchId
      ? MOCK_FEATURED_MATCH
      : MOCK_LIVE_MATCHES.find((m) => m.id === matchId) || MOCK_FEATURED_MATCH;

  return {
    match: structuredClone({
      ...MOCK_FEATURED_MATCH,
      ...baseMatch,
    }),
    details: structuredClone(MOCK_MATCH_CENTRE_DETAIL),
  };
}
