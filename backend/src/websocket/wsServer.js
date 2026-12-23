import { WebSocket, WebSocketServer } from 'ws';
import {
  WS_LIMITS,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { env } from '../config/env.js';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { OutboxEvent } from '../models/OutboxEvent.js';
import { getMatchScorecard } from '../services/matchService.js';
import { getInningsScorecard } from '../services/scoringService.js';
import { consumeWsTicket } from '../services/wsTicketService.js';
import { wsClientMessageSchema } from '../validators/wsValidators.js';
import { buildServerEvent } from './eventEnvelope.js';
import { createOutboxPublisher } from './outboxPublisher.js';
import { createWsMetrics, logWsEvent } from './wsMetrics.js';

function parseAllowedOrigins(clientUrl) {
  return new Set(
    String(clientUrl || '')
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean)
  );
}

function rejectUpgrade(socket, statusCode, statusText, message) {
  if (!socket.writable) return;
  const body = JSON.stringify({ success: false, message });
  socket.write(
    `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
      'Content-Type: application/json\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      'Connection: close\r\n\r\n' +
      body
  );
  socket.destroy();
}

async function buildMatchSnapshotPayload(matchId) {
  const { match, innings } = await getMatchScorecard(matchId);
  const activeInnings =
    innings.find((inn) => inn.inningsStatus === 'IN_PROGRESS') ||
    innings[innings.length - 1] ||
    null;

  let activeScorecard = null;
  let recentBalls = [];

  if (activeInnings) {
    const sc = await getInningsScorecard({
      matchId,
      inningsId: String(activeInnings._id),
    });
    activeScorecard = sc?.scorecard || null;
    recentBalls = await Ball.find({
      match: matchId,
      innings: activeInnings._id,
      isUndone: { $ne: true },
    })
      .populate('striker', 'fullName shortName')
      .populate('nonStriker', 'fullName shortName')
      .populate('bowler', 'fullName shortName')
      .sort({ sequenceNumber: -1 })
      .limit(24);
  }

  return {
    match,
    innings,
    activeInningsId: activeInnings ? String(activeInnings._id) : null,
    activeScorecard,
    recentBalls,
  };
}

export function attachWebSocketServer(
  httpServer,
  {
    wsPath = env.wsPath,
    clientUrl = env.clientUrl,
    maxConnections = WS_LIMITS.MAX_CONNECTIONS,
    maxPayloadBytes = WS_LIMITS.MAX_PAYLOAD_BYTES,
    heartbeatIntervalMs = WS_LIMITS.HEARTBEAT_INTERVAL_MS,
    replayBatchSize = WS_LIMITS.REPLAY_BATCH_SIZE,
    pollIntervalMs = 1500,
    startPublisher = true,
  } = {}
) {
  const allowedOrigins = parseAllowedOrigins(clientUrl);
  const metrics = createWsMetrics();
  const rooms = new Map(); // matchId -> Set<WebSocket>
  const clientStates = new Map(); // WebSocket -> { auth, subscribedMatches, bufferingMatches, sentEventIds, isAlive }

  metrics.activeRoomCounts = () => {
    const counts = {};
    for (const [mId, set] of rooms.entries()) {
      counts[mId] = set.size;
    }
    return counts;
  };

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: maxPayloadBytes,
  });

  function sendJson(ws, envelope) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    const state = clientStates.get(ws);
    if (state && envelope.eventId) {
      if (state.sentEventIds.has(envelope.eventId)) {
        return false;
      }
      state.sentEventIds.add(envelope.eventId);
      if (state.sentEventIds.size > 2000) {
        const oldest = state.sentEventIds.values().next().value;
        state.sentEventIds.delete(oldest);
      }
    }
    ws.send(JSON.stringify(envelope));
    return true;
  }

  function sendError(ws, code, message, matchId = null) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify(
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.ERROR,
          matchId,
          payload: { code, message },
        })
      )
    );
  }

  function broadcastToMatchRoom(envelope) {
    const matchId = envelope?.matchId ? String(envelope.matchId) : null;
    if (!matchId) return;
    const room = rooms.get(matchId);
    if (!room || room.size === 0) return;

    for (const ws of room) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const state = clientStates.get(ws);
      if (!state) continue;

      if (state.bufferingMatches.has(matchId)) {
        state.bufferingMatches.get(matchId).push(envelope);
        continue;
      }

      sendJson(ws, envelope);
    }
  }

  function addSocketToRoom(ws, matchId) {
    if (!rooms.has(matchId)) {
      rooms.set(matchId, new Set());
    }
    rooms.get(matchId).add(ws);
    const state = clientStates.get(ws);
    if (state) {
      state.subscribedMatches.add(matchId);
    }
  }

  function removeSocketFromRoom(ws, matchId) {
    const room = rooms.get(matchId);
    if (room) {
      room.delete(ws);
      if (room.size === 0) {
        rooms.delete(matchId);
      }
    }
    const state = clientStates.get(ws);
    if (state) {
      state.subscribedMatches.delete(matchId);
      state.bufferingMatches.delete(matchId);
    }
  }

  function cleanupSocket(ws) {
    const state = clientStates.get(ws);
    if (state) {
      for (const matchId of Array.from(state.subscribedMatches)) {
        removeSocketFromRoom(ws, matchId);
      }
      clientStates.delete(ws);
    }
    metrics.connectedClients = wss.clients.size;
  }

  async function sendSnapshotAndDrainBuffer(ws, matchId, watermark, reason = 'INITIAL_SUBSCRIPTION') {
    const state = clientStates.get(ws);
    if (!state) return;

    metrics.snapshotFallbacks += 1;
    const snapshotPayload = await buildMatchSnapshotPayload(matchId);
    sendJson(
      ws,
      buildServerEvent({
        type: WS_SERVER_EVENT_TYPES.MATCH_SNAPSHOT,
        matchId,
        sequenceNumber: watermark,
        payload: {
          ...snapshotPayload,
          snapshotReason: reason,
        },
      })
    );

    const buffered = (state.bufferingMatches.get(matchId) || [])
      .filter((e) => Number(e.sequenceNumber || 0) > watermark)
      .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));

    state.bufferingMatches.delete(matchId);
    for (const ev of buffered) {
      sendJson(ws, ev);
    }

    sendJson(
      ws,
      buildServerEvent({
        type: WS_SERVER_EVENT_TYPES.SUBSCRIBED,
        matchId,
        sequenceNumber: buffered.at(-1)?.sequenceNumber ?? watermark,
        payload: {
          mode: 'SNAPSHOT',
          watermarkSequence: watermark,
        },
      })
    );
  }

  async function handleSubscribeMatch(ws, { matchId, lastSequenceNumber }) {
    const state = clientStates.get(ws);
    if (!state) return;

    const match = await Match.findById(matchId);
    if (!match) {
      sendError(ws, 'MATCH_NOT_FOUND', `Match not found: ${matchId}`, matchId);
      return;
    }

    // 1. Register client & install live buffer BEFORE querying replay/watermark
    state.bufferingMatches.set(matchId, []);
    addSocketToRoom(ws, matchId);

    try {
      // 2. Capture committed sequence watermark
      const latestOutbox = await OutboxEvent.findOne({ matchId })
        .sort({ sequenceNumber: -1 });
      const watermark = Math.max(
        Number(match.nextSequenceNumber) || 0,
        Number(latestOutbox?.sequenceNumber) || 0
      );

      if (lastSequenceNumber === undefined || lastSequenceNumber === null) {
        await sendSnapshotAndDrainBuffer(ws, matchId, watermark, 'INITIAL_SUBSCRIPTION');
        return;
      }

      if (lastSequenceNumber > watermark) {
        await sendSnapshotAndDrainBuffer(ws, matchId, watermark, 'CLIENT_SEQUENCE_AHEAD');
        return;
      }

      if (lastSequenceNumber === watermark) {
        const buffered = (state.bufferingMatches.get(matchId) || [])
          .filter((e) => Number(e.sequenceNumber || 0) > watermark)
          .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));
        state.bufferingMatches.delete(matchId);
        for (const ev of buffered) {
          sendJson(ws, ev);
        }
        sendJson(
          ws,
          buildServerEvent({
            type: WS_SERVER_EVENT_TYPES.SUBSCRIBED,
            matchId,
            sequenceNumber: buffered.at(-1)?.sequenceNumber ?? watermark,
            payload: { mode: 'UP_TO_DATE', watermarkSequence: watermark },
          })
        );
        return;
      }

      // 3. Verify continuous replay history exists before streaming replay
      const missedCount = await OutboxEvent.countDocuments({
        matchId,
        sequenceNumber: { $gt: lastSequenceNumber, $lte: watermark },
      });

      const firstMissed = await OutboxEvent.findOne({
        matchId,
        sequenceNumber: { $gt: lastSequenceNumber, $lte: watermark },
      }).sort({ sequenceNumber: 1 });

      const expectedCount = watermark - lastSequenceNumber;
      if (
        !firstMissed ||
        firstMissed.sequenceNumber !== lastSequenceNumber + 1 ||
        missedCount < expectedCount
      ) {
        // History incomplete or pruned -> fall back cleanly to fresh snapshot (never silently skip gaps)
        await sendSnapshotAndDrainBuffer(ws, matchId, watermark, 'HISTORY_UNAVAILABLE');
        return;
      }

      // 4. Stream replay batches in strict ascending sequence order
      metrics.replaysStarted += 1;
      sendJson(
        ws,
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.REPLAY_STARTED,
          matchId,
          sequenceNumber: lastSequenceNumber,
          payload: {
            fromSequence: lastSequenceNumber + 1,
            toSequence: watermark,
            totalEvents: expectedCount,
          },
        })
      );

      let cursor = lastSequenceNumber;
      let replayedCount = 0;

      while (cursor < watermark) {
        const batch = await OutboxEvent.find({
          matchId,
          sequenceNumber: { $gt: cursor, $lte: watermark },
        })
          .sort({ sequenceNumber: 1 })
          .limit(replayBatchSize);

        if (!batch.length) break;

        for (const evt of batch) {
          if (evt.sequenceNumber !== cursor + 1) {
            throw new Error(
              `Sequence gap during replay for match ${matchId}: expected ${cursor + 1}, got ${evt.sequenceNumber}`
            );
          }
          sendJson(
            ws,
            buildServerEvent({
              type: evt.eventType,
              eventId: evt.eventId,
              matchId,
              sequenceNumber: evt.sequenceNumber,
              timestamp: evt.createdAt,
              payload: evt.payload,
            })
          );
          cursor = evt.sequenceNumber;
          replayedCount += 1;
        }
      }

      metrics.replaysCompleted += 1;
      sendJson(
        ws,
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.REPLAY_COMPLETED,
          matchId,
          sequenceNumber: watermark,
          payload: {
            replayedCount,
            watermarkSequence: watermark,
          },
        })
      );

      // 5. Deduplicate & drain buffered live events newer than watermark
      const buffered = (state.bufferingMatches.get(matchId) || [])
        .filter((e) => Number(e.sequenceNumber || 0) > watermark)
        .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));

      state.bufferingMatches.delete(matchId);
      for (const ev of buffered) {
        sendJson(ws, ev);
      }

      sendJson(
        ws,
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.SUBSCRIBED,
          matchId,
          sequenceNumber: buffered.at(-1)?.sequenceNumber ?? watermark,
          payload: {
            mode: 'REPLAYED',
            replayedCount,
            watermarkSequence: watermark,
          },
        })
      );
    } catch (err) {
      metrics.replayFailures += 1;
      state.bufferingMatches.delete(matchId);
      logWsEvent('error', 'subscribe_replay_failed', {
        matchId,
        error: err?.message,
      });
      // Safe snapshot fallback on transient replay error
      try {
        await sendSnapshotAndDrainBuffer(
          ws,
          matchId,
          Number(match.nextSequenceNumber) || 0,
          'REPLAY_RECOVERY_FALLBACK'
        );
      } catch {
        sendError(
          ws,
          'REPLAY_FAILED',
          'Unable to subscribe or replay match events',
          matchId
        );
      }
    }
  }

  wss.on('connection', (ws, _req, authContext) => {
    metrics.totalConnectionsAccepted += 1;
    clientStates.set(ws, {
      auth: authContext,
      subscribedMatches: new Set(),
      bufferingMatches: new Map(),
      sentEventIds: new Set(),
      isAlive: true,
    });
    metrics.connectedClients = wss.clients.size;

    ws.on('pong', () => {
      const st = clientStates.get(ws);
      if (st) st.isAlive = true;
    });

    ws.on('message', async (rawData) => {
      let parsed;
      try {
        const text =
          typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        parsed = JSON.parse(text);
      } catch {
        metrics.malformedMessages += 1;
        sendError(ws, 'MALFORMED_JSON', 'Message must be valid JSON');
        return;
      }

      const validated = wsClientMessageSchema.safeParse(parsed);
      if (!validated.success) {
        metrics.malformedMessages += 1;
        sendError(
          ws,
          'INVALID_MESSAGE',
          validated.error.issues.map((i) => i.message).join('; ')
        );
        return;
      }

      const msg = validated.data;
      if (msg.type === 'PING') {
        ws.send(
          JSON.stringify(
            buildServerEvent({
              type: WS_SERVER_EVENT_TYPES.PONG,
              payload: { serverTime: new Date().toISOString() },
            })
          )
        );
        return;
      }

      if (msg.type === 'UNSUBSCRIBE_MATCH') {
        removeSocketFromRoom(ws, msg.matchId);
        ws.send(
          JSON.stringify(
            buildServerEvent({
              type: WS_SERVER_EVENT_TYPES.UNSUBSCRIBED,
              matchId: msg.matchId,
              payload: { unsubscribed: true },
            })
          )
        );
        return;
      }

      if (msg.type === 'SUBSCRIBE_MATCH') {
        await handleSubscribeMatch(ws, msg);
      }
    });

    ws.on('close', () => cleanupSocket(ws));
    ws.on('error', () => cleanupSocket(ws));
  });

  const upgradeHandler = async (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== wsPath) {
        rejectUpgrade(socket, 404, 'Not Found', 'Unknown WebSocket endpoint');
        return;
      }

      const origin = String(req.headers.origin || '').trim().replace(/\/$/, '');
      if (!origin || (allowedOrigins.size > 0 && !allowedOrigins.has(origin))) {
        metrics.rejectedOrigins += 1;
        rejectUpgrade(
          socket,
          403,
          'Forbidden',
          'Origin not permitted for WebSocket connection'
        );
        return;
      }

      if (wss.clients.size >= maxConnections) {
        metrics.rejectedCapacity += 1;
        rejectUpgrade(
          socket,
          503,
          'Service Unavailable',
          'WebSocket connection capacity reached'
        );
        return;
      }

      // Reject any attempt to pass long-lived JWT in WS query parameters
      if (reqUrl.searchParams.has('token') || reqUrl.searchParams.has('jwt')) {
        metrics.rejectedTickets += 1;
        rejectUpgrade(
          socket,
          401,
          'Unauthorized',
          'Long-lived JWTs are not permitted in WebSocket URLs; request a single-use ticket via POST /api/auth/ws-ticket'
        );
        return;
      }

      let authContext = {
        authenticated: false,
        role: 'VIEWER',
        userId: null,
      };

      const ticket = reqUrl.searchParams.get('ticket');
      if (ticket !== null) {
        try {
          authContext = await consumeWsTicket(ticket);
        } catch (err) {
          metrics.rejectedTickets += 1;
          rejectUpgrade(
            socket,
            401,
            'Unauthorized',
            err?.message || 'Invalid WebSocket ticket'
          );
          return;
        }
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, authContext);
      });
    } catch (err) {
      logWsEvent('error', 'ws_upgrade_error', { error: err?.message });
      rejectUpgrade(socket, 500, 'Internal Server Error', 'Upgrade error');
    }
  };

  httpServer.on('upgrade', upgradeHandler);

  const heartbeatTimer = setInterval(() => {
    for (const ws of wss.clients) {
      const state = clientStates.get(ws);
      if (state && state.isAlive === false) {
        cleanupSocket(ws);
        ws.terminate();
        continue;
      }
      if (state) state.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, heartbeatIntervalMs);

  if (typeof heartbeatTimer.unref === 'function') {
    heartbeatTimer.unref();
  }

  const outboxPublisher = createOutboxPublisher({
    publishEventFn: broadcastToMatchRoom,
    metrics,
    pollIntervalMs,
  });

  if (startPublisher) {
    outboxPublisher.start();
  }

  async function close() {
    clearInterval(heartbeatTimer);
    httpServer.off('upgrade', upgradeHandler);
    await outboxPublisher.stop();

    for (const ws of wss.clients) {
      try {
        ws.close(1001, 'Server shutting down');
      } catch {
        ws.terminate();
      }
    }

    await new Promise((resolve) => {
      wss.close(() => resolve());
    });

    rooms.clear();
    clientStates.clear();
    metrics.connectedClients = 0;
  }

  return {
    wss,
    metrics,
    rooms,
    outboxPublisher,
    broadcastToMatchRoom,
    close,
  };
}
