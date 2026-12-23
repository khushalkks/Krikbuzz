import { env } from '../../config/env.js';
import { AI_PROMPT_VERSION } from './ai.constants.js';

/**
 * Single-instance TTL cache with sequence-scoped keys and match-level invalidation.
 * Note on scalability: Swap with Redis for shared multi-instance deployments.
 */
export function createAiCache({ defaultTtlMs = env.aiCacheTtlSeconds * 1000 } = {}) {
  const store = new Map(); // key -> { value, matchId, expiresAt }
  const inflight = new Map(); // key -> Promise

  function buildKey({
    scope,
    matchId,
    inningsId = 'all',
    sequenceNumber = 0,
    variant = 'default',
    model = env.geminiModel,
    promptVersion = AI_PROMPT_VERSION,
  }) {
    return [
      scope,
      String(matchId || 'none'),
      String(inningsId || 'all'),
      Number(sequenceNumber) || 0,
      String(variant),
      String(model),
      String(promptVersion),
    ].join(':');
  }

  function get(key) {
    const entry = store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry.value;
  }

  function set(key, value, { matchId = null, ttlMs = defaultTtlMs } = {}) {
    store.set(key, {
      value,
      matchId: matchId ? String(matchId) : null,
      expiresAt: Date.now() + ttlMs,
    });
  }

  async function getOrCompute(key, computeFn, opts = {}) {
    const cached = get(key);
    if (cached !== null) {
      return { value: cached, cacheHit: true };
    }

    if (inflight.has(key)) {
      const value = await inflight.get(key);
      return { value, cacheHit: true };
    }

    const promise = Promise.resolve()
      .then(() => computeFn())
      .then((value) => {
        set(key, value, opts);
        return value;
      })
      .finally(() => {
        inflight.delete(key);
      });

    inflight.set(key, promise);
    const value = await promise;
    return { value, cacheHit: false };
  }

  function invalidateMatch(matchId) {
    const target = String(matchId);
    for (const [k, entry] of store.entries()) {
      if (entry.matchId === target || k.includes(`:${target}:`)) {
        store.delete(k);
      }
    }
  }

  function clear() {
    store.clear();
    inflight.clear();
  }

  return {
    buildKey,
    get,
    set,
    getOrCompute,
    invalidateMatch,
    clear,
    size: () => store.size,
  };
}

export const aiCacheService = createAiCache();
