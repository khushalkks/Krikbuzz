import { env } from '../config/env.js';

const REQUEST_TIMEOUT_MS = 12000;

function sanitizeToken(text, token) {
  const raw = String(text || '');
  if (!token) return raw;
  return raw
    .split(token)
    .join('[REDACTED]')
    .replace(/api_token=[^&\s]+/gi, 'api_token=[REDACTED]');
}

export function isSportmonksConfigured() {
  return Boolean(env.sportmonksApiToken);
}

async function sportmonksGet(path, params = {}, options = {}) {
  const token = (options.apiToken ?? env.sportmonksApiToken ?? '').trim();
  const baseUrl = (options.baseUrl ?? env.sportmonksBaseUrl ?? '').replace(
    /\/$/,
    ''
  );
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  if (!token) {
    throw new Error('Sportmonks API token is not configured.');
  }
  if (!baseUrl) {
    throw new Error('Sportmonks base URL is not configured.');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  url.searchParams.set('api_token', token);

  let response;
  try {
    response = await fetchImpl(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(
      `Sportmonks request failed: ${sanitizeToken(err?.message || 'Network error', token)}`
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const providerMessage =
      payload?.message?.message ||
      payload?.message ||
      `HTTP ${response.status}`;
    throw new Error(
      `Sportmonks API error (${response.status}): ${sanitizeToken(providerMessage, token)}`
    );
  }

  return payload;
}

export const sportmonksClient = {
  isConfigured: isSportmonksConfigured,

  async fetchLiveScores(options = {}) {
    const payload = await sportmonksGet(
      '/livescores',
      {
        include: 'localteam,visitorteam,runs,league,venue',
      },
      options
    );
    return Array.isArray(payload?.data) ? payload.data : [];
  },

  async fetchUpcomingFixtures({ daysAhead = 14, perPage = 12 } = {}, options = {}) {
    const today = new Date();
    const start = new Date(today.getTime() - 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const end = new Date(today.getTime() + daysAhead * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const payload = await sportmonksGet(
      '/fixtures',
      {
        'filter[starts_between]': `${start},${end}`,
        include: 'localteam,visitorteam,runs,league,venue',
        sort: 'starting_at',
        per_page: perPage,
      },
      options
    );
    return Array.isArray(payload?.data) ? payload.data : [];
  },

  async fetchFixtureDetails(fixtureId, options = {}) {
    const payload = await sportmonksGet(
      `/fixtures/${encodeURIComponent(String(fixtureId))}`,
      {
        include:
          'localteam,visitorteam,runs,league,venue,batting.batsman,batting.result,bowling.bowler,balls,tosswon,scoreboards',
      },
      options
    );
    return payload?.data || null;
  },
};
