import { LEADERBOARD_CONFIG } from '../constants/appConstants.js';

/**
 * Safe single-instance TTL cache for leaderboard queries.
 * Note: Not shared across horizontally scaled instances without Redis.
 * Always invalidated on prediction settlement, correction, or tournament updates.
 */
export function createLeaderboardCache({
  defaultTtlMs = LEADERBOARD_CONFIG.CACHE_TTL_MS,
} = {}) {
  const store = new Map();
  let hits = 0;
  let misses = 0;
  let invalidations = 0;

  function get(key) {
    const entry = store.get(key);
    if (!entry) {
      misses += 1;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      store.delete(key);
      misses += 1;
      return null;
    }
    hits += 1;
    return entry.value;
  }

  function set(key, value, ttlMs = defaultTtlMs) {
    store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  function invalidateByPrefix(prefix) {
    let removed = 0;
    for (const k of store.keys()) {
      if (k.startsWith(prefix)) {
        store.delete(k);
        removed += 1;
      }
    }
    invalidations += 1;
    return removed;
  }

  function invalidateAll() {
    store.clear();
    invalidations += 1;
  }

  function stats() {
    return {
      entries: store.size,
      hits,
      misses,
      invalidations,
      ttlMs: defaultTtlMs,
    };
  }

  return {
    get,
    set,
    invalidateByPrefix,
    invalidateAll,
    stats,
  };
}

export const leaderboardCache = createLeaderboardCache();
