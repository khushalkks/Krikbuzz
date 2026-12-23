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
