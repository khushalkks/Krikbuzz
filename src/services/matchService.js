import { apiRequest, isBackendConfigured } from './apiClient';
import {
  MOCK_FEATURED_MATCH,
  MOCK_LIVE_MATCHES,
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
  await delayWithSignal(180, signal);
  return structuredClone(MOCK_FEATURED_MATCH);
}

export async function fetchLiveMatches({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/matches/live', { signal });
  }
  await delayWithSignal(220, signal);
  return structuredClone(MOCK_LIVE_MATCHES);
}

export async function fetchUpcomingMatches({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/matches/upcoming', { signal });
  }
  await delayWithSignal(240, signal);
  return structuredClone(MOCK_UPCOMING_MATCHES);
}

export async function fetchPredictionHighlight({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/predictions/highlight', { signal });
  }
  await delayWithSignal(180, signal);
  return structuredClone(MOCK_PREDICTION_HIGHLIGHT);
}

export async function fetchMatchById(matchId, { signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest(`/matches/${encodeURIComponent(matchId)}`, { signal });
  }
  await delayWithSignal(180, signal);
  if (MOCK_FEATURED_MATCH.id === matchId) {
    return structuredClone(MOCK_FEATURED_MATCH);
  }
  const liveMatch = MOCK_LIVE_MATCHES.find((m) => m.id === matchId);
  if (liveMatch) {
    return structuredClone(liveMatch);
  }
  const upcoming = MOCK_UPCOMING_MATCHES.find((m) => m.id === matchId);
  return upcoming ? structuredClone(upcoming) : null;
}
