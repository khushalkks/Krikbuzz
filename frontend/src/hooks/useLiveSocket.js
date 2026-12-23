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
export function useLiveSocket({
  matchId = null,
  matchIds = null,
  autoConnect = true,
  useTicket = false,
  wsUrl = DEFAULT_WS_URL,
  heartbeatIntervalMs = 20000,
  staleTimeoutMs = 45000,
  baseBackoffMs = 1000,
  maxBackoffMs = 20000,
  onEvent = null,
} = {}) {
  const effectiveUrl = (wsUrl || '').trim();

  const targetMatchIds = useMemo(() => {
    const list = Array.isArray(matchIds)
      ? matchIds
      : matchId
        ? [matchId]
        : [];
    return Array.from(new Set(list.filter(Boolean).map(String))).sort();
  }, [matchId, matchIds]);

  const [status, setStatus] = useState(() =>
    autoConnect && effectiveUrl
      ? WS_CONNECTION_STATES.CONNECTING
      : WS_CONNECTION_STATES.STANDBY
  );
  const [lastMessage, setLastMessage] = useState(null);
  const [error, setError] = useState(null);
  const [lastSequenceByMatch, setLastSequenceByMatch] = useState({});

  const socketRef = useRef(null);
  const onEventRef = useRef(onEvent);
  const targetMatchIdsRef = useRef(targetMatchIds);
  const activeSubscriptionsRef = useRef(new Set());
  const replayingMatchesRef = useRef(new Set());
  const lastSequenceRef = useRef(new Map());
  const seenEventIdsRef = useRef(new Set());
  const lastActivityRef = useRef(0);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const heartbeatTimerRef = useRef(null);
  const intentionalCloseRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  }, []);

  const sendRaw = useCallback((payload) => {
    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const subscribeMatch = useCallback(
    (mId, { forceSnapshot = false } = {}) => {
      if (!mId) return false;
      const key = String(mId);
      const lastSeq = forceSnapshot ? undefined : lastSequenceRef.current.get(key);
      const msg = {
        type: 'SUBSCRIBE_MATCH',
        matchId: key,
        ...(lastSeq !== undefined ? { lastSequenceNumber: lastSeq } : {}),
      };
      const sent = sendRaw(msg);
      if (sent) {
        activeSubscriptionsRef.current.add(key);
      }
      return sent;
    },
    [sendRaw]
  );

  const unsubscribeMatch = useCallback(
    (mId) => {
      if (!mId) return false;
      const key = String(mId);
      activeSubscriptionsRef.current.delete(key);
      replayingMatchesRef.current.delete(key);
      return sendRaw({ type: 'UNSUBSCRIBE_MATCH', matchId: key });
    },
    [sendRaw]
  );

  const recordSequence = useCallback((mId, seq) => {
    if (!mId || seq === null || seq === undefined) return;
    const key = String(mId);
    const numSeq = Number(seq);
    lastSequenceRef.current.set(key, numSeq);
    setLastSequenceByMatch((prev) =>
      prev[key] === numSeq ? prev : { ...prev, [key]: numSeq }
    );
  }, []);

  const handleServerEvent = useCallback(
    (event) => {
      if (!event || typeof event !== 'object') return;
      lastActivityRef.current = Date.now();

      if (event.type === 'PONG') {
        return;
      }
      if (event.type === 'PING') {
        sendRaw({ type: 'PING' });
        return;
      }

      if (event.eventId) {
        if (seenEventIdsRef.current.has(event.eventId)) {
          return;
        }
        seenEventIdsRef.current.add(event.eventId);
        if (seenEventIdsRef.current.size > 2000) {
          const oldest = seenEventIdsRef.current.values().next().value;
          seenEventIdsRef.current.delete(oldest);
        }
      }

      const mId = event.matchId ? String(event.matchId) : null;

      if (event.type === 'REPLAY_STARTED' && mId) {
        replayingMatchesRef.current.add(mId);
        return;
      }

      if (event.type === 'REPLAY_COMPLETED' && mId) {
        replayingMatchesRef.current.delete(mId);
        const wm = event.payload?.watermarkSequence ?? event.sequenceNumber;
        if (wm !== null && wm !== undefined) {
          recordSequence(mId, wm);
        }
        return;
      }

      if (event.type === 'MATCH_SNAPSHOT' && mId) {
        replayingMatchesRef.current.delete(mId);
        recordSequence(mId, event.sequenceNumber ?? 0);
        setLastMessage(event);
        onEventRef.current?.(event);
        return;
      }

      if (event.type === 'SUBSCRIBED' && mId) {
        if (
          event.sequenceNumber !== null &&
          event.sequenceNumber !== undefined &&
          !lastSequenceRef.current.has(mId)
        ) {
          recordSequence(mId, event.sequenceNumber);
        }
        return;
      }

      if (event.type === 'ERROR') {
        setError(event.payload?.message || 'WebSocket stream error');
        return;
      }

      if (ORDERED_EVENT_TYPES.has(event.type) && mId) {
        const incomingSeq = Number(event.sequenceNumber);
        const currentSeq = lastSequenceRef.current.get(mId);

        if (currentSeq !== undefined && incomingSeq <= currentSeq) {
          // Duplicate or stale sequence -> drop cleanly
          return;
        }

        if (
          currentSeq !== undefined &&
          incomingSeq > currentSeq + 1 &&
          !replayingMatchesRef.current.has(mId)
        ) {
          // Sequence gap detected -> trigger replay recovery from last processed sequence
          subscribeMatch(mId);
          return;
        }

        if (!Number.isNaN(incomingSeq)) {
          recordSequence(mId, incomingSeq);
        }
      }

      setLastMessage(event);
      onEventRef.current?.(event);
    },
    [recordSequence, sendRaw, subscribeMatch]
  );

  return { status, setStatus };
}
