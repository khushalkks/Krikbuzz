import { apiRequest, isBackendConfigured } from './apiClient';
import { MOCK_CRICKET_NEWS } from './mockData';
import { delayWithSignal } from './serviceUtils';

export async function fetchLatestNews({ category = 'ALL', limit = 4, signal } = {}) {
  if (isBackendConfigured()) {
    const query = new URLSearchParams({ category, limit: String(limit) });
    const data = await apiRequest(`/news?${query.toString()}`, { signal });
    return Array.isArray(data) ? data : data?.articles || [];
  }
  await delayWithSignal(200, signal);
  const filtered =
    category === 'ALL'
      ? MOCK_CRICKET_NEWS
      : MOCK_CRICKET_NEWS.filter((item) => item.category === category);
  return structuredClone(filtered.slice(0, limit));
}
