import { WS_LIMITS } from '../constants/appConstants.js';
import { OutboxEvent } from '../models/OutboxEvent.js';
import { buildServerEvent } from './eventEnvelope.js';
import { logWsEvent } from './wsMetrics.js';

const listeners = new Set();

export function registerOutboxWakeupListener(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Invoked ONLY AFTER a MongoDB scoring/match transaction successfully commits.
 * Wakes active local outbox publishers to fan out committed events immediately.
 */
export function notifyOutboxCommitted() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Listeners log independently
    }
  }
}

/**
 * Outbox publisher worker.
 * Note on scalability: Local WebSocket fan-out notifies sockets connected to THIS backend instance.
 * When scaling horizontally across multiple instances, swap `publishEventFn` with a Redis Pub/Sub
 * channel broadcaster while keeping this exact transactional outbox + replay contract.
 */
export function createOutboxPublisher({
  publishEventFn,
  metrics = null,
  pollIntervalMs = 2000,
  batchSize = 100,
  maxRetries = WS_LIMITS.MAX_OUTBOX_RETRIES,
} = {}) {
  let timer = null;
  let inFlightPromise = null;
  let rerunRequested = false;
  const publishedEventIds = new Set();

  function rememberPublished(eventId) {
    publishedEventIds.add(String(eventId));
    if (publishedEventIds.size > 5000) {
      const oldest = publishedEventIds.values().next().value;
      publishedEventIds.delete(oldest);
    }
  }

  async function processOnce() {
    if (inFlightPromise) {
      rerunRequested = true;
      return inFlightPromise;
    }

    inFlightPromise = (async () => {
      let processedCount = 0;
      try {
        const pendingEvents = await OutboxEvent.find({ status: 'PENDING' })
          .sort({ matchId: 1, roomId: 1, sequenceNumber: 1 })
          .limit(batchSize);

        // Preserve strict per-match / per-room ordering: if sequence N fails for a scope,
        // block sequence N+1 for that scope until N publishes.
        const blockedScopes = new Set();

        for (const evt of pendingEvents) {
          const scopeKey = evt.roomId
            ? `room:${String(evt.roomId)}`
            : `match:${String(evt.matchId)}`;
          if (blockedScopes.has(scopeKey)) {
            continue;
          }

          if (publishedEventIds.has(String(evt.eventId))) {
            await OutboxEvent.updateOne(
              { _id: evt._id, status: 'PENDING' },
              { $set: { status: 'PUBLISHED', publishedAt: new Date() } }
            );
            continue;
          }

          const envelope = buildServerEvent({
            type: evt.eventType,
            eventId: evt.eventId,
            matchId: evt.matchId ? String(evt.matchId) : null,
            roomId: evt.roomId ? String(evt.roomId) : null,
            sequenceNumber: evt.sequenceNumber,
            timestamp: evt.createdAt,
            payload: evt.payload,
          });

          try {
            if (typeof publishEventFn === 'function') {
              await publishEventFn(envelope);
            }

            await OutboxEvent.updateOne(
              { _id: evt._id, status: 'PENDING' },
              {
                $set: {
                  status: 'PUBLISHED',
                  publishedAt: new Date(),
                  lastError: '',
                },
              }
            );

            rememberPublished(evt.eventId);
            processedCount += 1;
            if (metrics) metrics.eventsPublished += 1;
          } catch (err) {
            blockedScopes.add(scopeKey);
            const nextRetry = (Number(evt.retryCount) || 0) + 1;
            if (metrics) {
              metrics.publishRetries += 1;
              if (nextRetry >= maxRetries) {
                metrics.publishFailures += 1;
              }
            }
            await OutboxEvent.updateOne(
              { _id: evt._id },
              {
                $set: {
                  retryCount: nextRetry,
                  lastError: err?.message || 'Outbox fan-out failure',
                },
              }
            );
            logWsEvent('error', 'outbox_publish_failed', {
              eventId: evt.eventId,
              scope: scopeKey,
              matchId: evt.matchId ? String(evt.matchId) : null,
              roomId: evt.roomId ? String(evt.roomId) : null,
              sequenceNumber: evt.sequenceNumber,
              retryCount: nextRetry,
              error: err?.message,
            });
          }
        }
      } finally {
        inFlightPromise = null;
        if (rerunRequested) {
          rerunRequested = false;
          // Drain events committed while this batch was executing
          await processOnce();
        }
      }
      return processedCount;
    })();

    return inFlightPromise;
  }

  const unregister = registerOutboxWakeupListener(() => {
    processOnce().catch(() => {});
  });

  function start() {
    if (timer) return;
    timer = setInterval(() => {
      processOnce().catch(() => {});
    }, pollIntervalMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  async function stop() {
    unregister();
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (inFlightPromise) {
      await inFlightPromise.catch(() => {});
    }
  }

  return {
    start,
    stop,
    processOnce,
    flush: processOnce,
  };
}
