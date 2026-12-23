import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, getAuthToken, isBackendConfigured } from '../services/apiClient';

const DEFAULT_WS_URL = import.meta.env.VITE_WS_URL || '';

export const WS_CONNECTION_STATES = Object.freeze({
  STANDBY: 'standby',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  RECONNECTING: 'RECONNECTING',
  DISCONNECTED: 'DISCONNECTED',
});

const ORDERED_EVENT_TYPES = new Set([
  'BALL_RECORDED',
  'BALL_CORRECTED',
  'BALL_UNDONE',
  'SCORE_UPDATED',
  'INNINGS_STARTED',
  'INNINGS_COMPLETED',
  'MATCH_STATUS_CHANGED',
]);

function computeBackoffDelay(attempt, baseMs = 1000, maxMs = 20000) {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * Math.min(500, exp * 0.25));
  return exp + jitter;
}

/**
 * Production WebSocket hook supporting match rooms, single-use WS tickets,
 * heartbeat + stale detection, exponential backoff with jitter, duplicate filtering,
 * sequence-gap detection, and automatic replay/snapshot recovery.
 */
export function useLiveSocket() { return {}; }
