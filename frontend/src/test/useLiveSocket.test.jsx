import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveSocket, WS_CONNECTION_STATES } from '../hooks/useLiveSocket';
import { applyLiveEventToMatchCentre } from '../services/matchService';

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.sent = [];
    this.closeCalls = [];
    MockWebSocket.instances.push(this);
  }

  send(data) {
    this.sent.push(JSON.parse(data));
  }

  close(code = 1000, reason = '') {
    this.closeCalls.push({ code, reason });
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code, reason });
  }

  triggerOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.({});
  }

  triggerMessage(payload) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

describe('useLiveSocket hook & live recovery', () => {
  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('transitions CONNECTING -> CONNECTED, handles snapshot, filters duplicates, detects sequence gaps, reconnects with backoff, and cleans up', async () => {
    const received = [];
    const { result, unmount } = renderHook(() =>
      useLiveSocket({
        matchId: '665000000000000000000010',
        wsUrl: 'ws://localhost:5000/ws',
        baseBackoffMs: 500,
        maxBackoffMs: 2000,
        onEvent: (ev) => received.push(ev),
      })
    );

    expect(result.current.status).toBe(WS_CONNECTION_STATES.CONNECTING);

    await act(async () => {
      vi.advanceTimersByTime(10);
    });

    const ws1 = MockWebSocket.instances[0];
    expect(ws1).toBeDefined();

    await act(async () => {
      ws1.triggerOpen();
    });
    expect(result.current.status).toBe(WS_CONNECTION_STATES.CONNECTED);
    expect(result.current.connectionLabel).toBe('Live');
    expect(ws1.sent[0]).toEqual({
      type: 'SUBSCRIBE_MATCH',
      matchId: '665000000000000000000010',
    });

    // Receive MATCH_SNAPSHOT watermark = 10
    await act(async () => {
      ws1.triggerMessage({
        version: 1,
        type: 'MATCH_SNAPSHOT',
        eventId: 'snap-10',
        matchId: '665000000000000000000010',
        sequenceNumber: 10,
        payload: {
          match: {
            _id: '665000000000000000000010',
            title: 'IND vs AUS',
            format: 'T20',
            status: 'LIVE',
            venue: 'MCG',
            startTime: new Date().toISOString(),
            teamA: { _id: 't1', name: 'India', shortName: 'IND' },
            teamB: { _id: 't2', name: 'Australia', shortName: 'AUS' },
          },
          innings: [],
        },
      });
    });

    expect(result.current.lastSequenceByMatch['665000000000000000000010']).toBe(10);

    // Receive seq 11 twice (duplicate eventId AND duplicate seq) -> accepted only once
    await act(async () => {
      ws1.triggerMessage({
        version: 1,
        type: 'BALL_RECORDED',
        eventId: 'evt-11',
        matchId: '665000000000000000000010',
        sequenceNumber: 11,
        payload: { runs: 4 },
      });
      ws1.triggerMessage({
        version: 1,
        type: 'BALL_RECORDED',
        eventId: 'evt-11',
        matchId: '665000000000000000000010',
        sequenceNumber: 11,
        payload: { runs: 4 },
      });
      ws1.triggerMessage({
        version: 1,
        type: 'BALL_RECORDED',
        eventId: 'evt-11-diff-id',
        matchId: '665000000000000000000010',
        sequenceNumber: 11,
        payload: { runs: 4 },
      });
    });

    expect(received.filter((e) => e.type === 'BALL_RECORDED')).toHaveLength(1);
    expect(result.current.lastSequenceByMatch['665000000000000000000010']).toBe(11);

    // Sequence gap (receiving seq 13 when last is 11) -> triggers replay SUBSCRIBE_MATCH(lastSequenceNumber: 11)
    await act(async () => {
      ws1.triggerMessage({
        version: 1,
        type: 'BALL_RECORDED',
        eventId: 'evt-13',
        matchId: '665000000000000000000010',
        sequenceNumber: 13,
        payload: {},
      });
    });

    expect(received.filter((e) => e.type === 'BALL_RECORDED')).toHaveLength(1);
    expect(ws1.sent.at(-1)).toEqual({
      type: 'SUBSCRIBE_MATCH',
      matchId: '665000000000000000000010',
      lastSequenceNumber: 11,
    });

    // Unexpected close triggers RECONNECTING and re-subscribes with lastSequenceNumber: 11
    await act(async () => {
      ws1.readyState = MockWebSocket.CLOSED;
      ws1.onclose?.({ code: 1006 });
    });
    expect(result.current.status).toBe(WS_CONNECTION_STATES.RECONNECTING);
    expect(result.current.connectionLabel).toBe('Reconnecting');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(MockWebSocket.instances).toHaveLength(2);
    const ws2 = MockWebSocket.instances[1];
    await act(async () => {
      ws2.triggerOpen();
    });
    expect(ws2.sent[0]).toEqual({
      type: 'SUBSCRIBE_MATCH',
      matchId: '665000000000000000000010',
      lastSequenceNumber: 11,
    });

    // Unmount cleanly closes active socket
    unmount();
    expect(ws2.closeCalls).toHaveLength(1);
  });

});
