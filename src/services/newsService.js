import { apiRequest, isBackendConfigured } from './apiClient';
import { MOCK_CRICKET_NEWS } from './mockData';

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

export async function fetchLatestNews({ category = 'ALL', limit = 4, signal } = {}) {
  if (isBackendConfigured()) {
    const query = new URLSearchParams({ category, limit: String(limit) });
    return apiRequest(`/news?${query.toString()}`, { signal });
  }
  await delayWithSignal(260, signal);
  const filtered =
    category === 'ALL'
      ? MOCK_CRICKET_NEWS
      : MOCK_CRICKET_NEWS.filter((item) => item.category === category);
  return structuredClone(filtered.slice(0, limit));
}
