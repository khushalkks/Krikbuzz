import crypto from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import {
  CHAT_SPAM_CONFIG,
  WS_LIMITS,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { env } from '../config/env.js';
import { Ball } from '../models/Ball.js';
import { ChatRoom } from '../models/ChatRoom.js';
import { Match } from '../models/Match.js';
import { OutboxEvent } from '../models/OutboxEvent.js';
import { User } from '../models/User.js';
import {
  addMessageReaction,
  deleteChatMessage,
  editChatMessage,
  getChatRoomDetails,
  getRoomMessagesHistory,
  removeMessageReaction,
  sendChatMessage,
} from '../services/chatService.js';
import { voteInChatPoll } from '../services/chatPollService.js';
import { getMatchScorecard } from '../services/matchService.js';
import { getInningsScorecard } from '../services/scoringService.js';
import { consumeWsTicket } from '../services/wsTicketService.js';
import { resolveMatchObjectId } from '../utils/matchResolver.js';
import { wsClientMessageSchema } from '../validators/wsValidators.js';
import { buildServerEvent } from './eventEnvelope.js';
import { createOutboxPublisher } from './outboxPublisher.js';
import { createWsMetrics, logWsEvent } from './wsMetrics.js';
import { createWsPubSubAdapter } from './wsPubSubAdapter.js';

const activeEngines = new Set();

export function getActiveRoomOnlineCount(roomId) {
  if (!roomId) return 0;
  let maxCount = 0;
  for (const engine of activeEngines) {
    const count = engine.getRoomOnlineCount(roomId);
    if (count > maxCount) maxCount = count;
  }
  return maxCount;
}

export function getWsHealthSnapshot() {
  if (activeEngines.size === 0) {
    return {
      status: 'standby',
      activeInstances: 0,
      connectedClients: 0,
      activeMatchRooms: 0,
      activeChatRooms: 0,
      eventsPublished: 0,
      publishRetries: 0,
      publishFailures: 0,
      replayFailures: 0,
    };
  }

  let connectedClients = 0;
  let activeMatchRooms = 0;
  let activeChatRooms = 0;
  let eventsPublished = 0;
  let publishRetries = 0;
  let publishFailures = 0;
  let replayFailures = 0;

  for (const engine of activeEngines) {
    connectedClients += engine.metrics?.connectedClients || 0;
    activeMatchRooms += engine.rooms?.size || 0;
    activeChatRooms += engine.chatRooms?.size || 0;
    eventsPublished += engine.metrics?.eventsPublished || 0;
    publishRetries += engine.metrics?.publishRetries || 0;
    publishFailures += engine.metrics?.publishFailures || 0;
    replayFailures += engine.metrics?.replayFailures || 0;
  }

  return {
    status: publishFailures > 5 ? 'degraded' : 'ok',
    activeInstances: activeEngines.size,
    connectedClients,
    activeMatchRooms,
    activeChatRooms,
    eventsPublished,
    publishRetries,
    publishFailures,
    replayFailures,
  };
}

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
    redisUrl = env.redisUrl,
    pubSubBus = null,
  } = {}
) {
  const allowedOrigins = parseAllowedOrigins(clientUrl);
  const metrics = createWsMetrics();
  const rooms = new Map(); // matchId -> Set<WebSocket>
  const chatRooms = new Map(); // roomId -> Set<WebSocket>
  const typingByRoom = new Map(); // roomId -> Map<userId, { userId, username, timerId }>
  const lastTypingBroadcastAt = new Map(); // `${roomId}:${userId}` -> timestamp
  const clientStates = new Map(); // WebSocket -> state

  function getRoomOnlineCount(roomId) {
    const key = String(roomId);
    const set = chatRooms.get(key);
    if (!set || set.size === 0) return 0;
    const distinctParticipants = new Set();
    for (const sock of set) {
      if (sock.readyState !== WebSocket.OPEN) continue;
      const st = clientStates.get(sock);
      if (!st) continue;
      if (st.auth?.authenticated && st.auth?.userId) {
        distinctParticipants.add(`u:${st.auth.userId}`);
      } else {
        distinctParticipants.add(`anon:${st.clientId}`);
      }
    }
    return distinctParticipants.size;
  }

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

    if (
      state?.contractMode &&
      envelope?.type === WS_SERVER_EVENT_TYPES.BALL_RECORDED
    ) {
      const ballObj = envelope.payload?.ball || {};
      const ballSeq = Number(
        ballObj.seq ?? ballObj.sequenceNumber ?? envelope.sequenceNumber
      );
      if (Number.isInteger(ballSeq)) {
        if (state.sentBallSeqs.has(ballSeq)) {
          return false;
        }
        state.sentBallSeqs.add(ballSeq);
      }
      ws.send(
        JSON.stringify({
          type: 'ball',
          seq: ballSeq,
          version: envelope.version || 1,
          eventId: envelope.eventId,
          matchId: envelope.matchId,
          sequenceNumber: ballSeq,
          timestamp: envelope.timestamp,
          ball: { ...ballObj, seq: ballSeq },
          payload: envelope.payload,
        })
      );
      return true;
    }

    ws.send(JSON.stringify(envelope));
    return true;
  }

  function sendError(ws, code, message, matchId = null, roomId = null) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify(
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.ERROR,
          matchId,
          roomId,
          payload: { code, message },
        })
      )
    );
  }

  function broadcastToChatRoom(envelope) {
    const roomId = envelope?.roomId ? String(envelope.roomId) : null;
    if (!roomId) return;
    const room = chatRooms.get(roomId);
    if (!room || room.size === 0) return;

    for (const ws of room) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const state = clientStates.get(ws);
      if (!state) continue;

      if (state.bufferingChatRooms.has(roomId)) {
        state.bufferingChatRooms.get(roomId).push(envelope);
        continue;
      }

      sendJson(ws, envelope);
    }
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

  function broadcastLocalEvent(envelope) {
    if (envelope?.roomId) {
      broadcastToChatRoom(envelope);
    } else if (envelope?.matchId) {
      broadcastToMatchRoom(envelope);
    }
  }

  const pubSubAdapter = createWsPubSubAdapter({
    redisUrl,
    bus: pubSubBus,
    onRemoteEvent(envelope) {
      broadcastLocalEvent(envelope);
    },
  });

  function broadcastEvent(envelope) {
    broadcastLocalEvent(envelope);
    pubSubAdapter.publish(envelope);
  }

  function addSocketToChatRoom(ws, roomId) {
    const key = String(roomId);
    if (!chatRooms.has(key)) {
      chatRooms.set(key, new Set());
    }
    chatRooms.get(key).add(ws);
    const state = clientStates.get(ws);
    if (state) {
      state.subscribedChatRooms.add(key);
    }
  }

  function emitTypingUpdate(roomId) {
    const key = String(roomId);
    const roomTyping = typingByRoom.get(key);
    const list = roomTyping
      ? Array.from(roomTyping.values()).map((entry) => ({
          userId: entry.userId,
          username: entry.username,
        }))
      : [];
    broadcastToChatRoom(
      buildServerEvent({
        type: WS_SERVER_EVENT_TYPES.CHAT_TYPING_UPDATED,
        roomId: key,
        payload: {
          roomId: key,
          typingUsers: list,
        },
      })
    );
  }

  function clearUserTypingInRoom(roomId, userId) {
    const key = String(roomId);
    const uid = String(userId);
    const roomTyping = typingByRoom.get(key);
    if (!roomTyping || !roomTyping.has(uid)) return false;
    const existing = roomTyping.get(uid);
    if (existing?.timerId) clearTimeout(existing.timerId);
    roomTyping.delete(uid);
    if (roomTyping.size === 0) {
      typingByRoom.delete(key);
    }
    emitTypingUpdate(key);
    return true;
  }

  function removeSocketFromChatRoom(ws, roomId, { notifyLeave = true } = {}) {
    const key = String(roomId);
    const state = clientStates.get(ws);
    const wasMember = state?.subscribedChatRooms?.has(key) || false;
    const room = chatRooms.get(key);
    if (room) {
      room.delete(ws);
      if (room.size === 0) {
        chatRooms.delete(key);
      }
    }
    if (state) {
      state.subscribedChatRooms.delete(key);
      state.bufferingChatRooms.delete(key);
      if (state.auth?.authenticated && state.auth?.userId) {
        clearUserTypingInRoom(key, state.auth.userId);
      }
    }
    if (notifyLeave && wasMember) {
      broadcastToChatRoom(
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.CHAT_USER_LEFT,
          roomId: key,
          payload: {
            roomId: key,
            onlineCount: getRoomOnlineCount(key),
          },
        })
      );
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
      for (const roomId of Array.from(state.subscribedChatRooms || [])) {
        removeSocketFromChatRoom(ws, roomId, { notifyLeave: true });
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

  async function sendRoomSnapshotAndDrainBuffer(
    ws,
    roomId,
    watermark,
    reason = 'INITIAL_JOIN'
  ) {
    const state = clientStates.get(ws);
    if (!state) return;

    const roomDetails = await getChatRoomDetails(roomId, getRoomOnlineCount);
    const history = await getRoomMessagesHistory(roomId, { limit: 30 });

    sendJson(
      ws,
      buildServerEvent({
        type: WS_SERVER_EVENT_TYPES.CHAT_ROOM_UPDATED,
        roomId,
        sequenceNumber: watermark,
        payload: {
          room: roomDetails,
          recentMessages: history.messages,
          onlineCount: getRoomOnlineCount(roomId),
          snapshotReason: reason,
        },
      })
    );

    const buffered = (state.bufferingChatRooms.get(roomId) || [])
      .filter((e) => Number(e.sequenceNumber || 0) > watermark)
      .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));

    state.bufferingChatRooms.delete(roomId);
    for (const ev of buffered) {
      sendJson(ws, ev);
    }

    sendJson(
      ws,
      buildServerEvent({
        type: WS_SERVER_EVENT_TYPES.SUBSCRIBED,
        roomId,
        sequenceNumber: buffered.at(-1)?.sequenceNumber ?? watermark,
        payload: {
          mode: 'ROOM_SNAPSHOT',
          roomId,
          watermarkSequence: watermark,
        },
      })
    );
  }

  async function handleJoinRoom(ws, { roomId, lastSequenceNumber }) {
    const state = clientStates.get(ws);
    if (!state) return;

    const room = await ChatRoom.findById(roomId);
    if (!room || !room.isActive) {
      sendError(ws, 'ROOM_NOT_FOUND', `Chat room not found: ${roomId}`, null, roomId);
      return;
    }

    state.bufferingChatRooms.set(roomId, []);
    addSocketToChatRoom(ws, roomId);

    try {
      const latestOutbox = await OutboxEvent.findOne({ roomId })
        .sort({ sequenceNumber: -1 });
      const watermark = Math.max(
        Number(room.nextSequenceNumber) || 0,
        Number(latestOutbox?.sequenceNumber) || 0
      );

      if (lastSequenceNumber === undefined || lastSequenceNumber === null) {
        await sendRoomSnapshotAndDrainBuffer(ws, roomId, watermark, 'INITIAL_JOIN');
      } else if (lastSequenceNumber > watermark) {
        await sendRoomSnapshotAndDrainBuffer(ws, roomId, watermark, 'CLIENT_SEQUENCE_AHEAD');
      } else if (lastSequenceNumber === watermark) {
        const buffered = (state.bufferingChatRooms.get(roomId) || [])
          .filter((e) => Number(e.sequenceNumber || 0) > watermark)
          .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));
        state.bufferingChatRooms.delete(roomId);
        for (const ev of buffered) {
          sendJson(ws, ev);
        }
        sendJson(
          ws,
          buildServerEvent({
            type: WS_SERVER_EVENT_TYPES.SUBSCRIBED,
            roomId,
            sequenceNumber: buffered.at(-1)?.sequenceNumber ?? watermark,
            payload: { mode: 'UP_TO_DATE', roomId, watermarkSequence: watermark },
          })
        );
      } else {
        const missedCount = await OutboxEvent.countDocuments({
          roomId,
          sequenceNumber: { $gt: lastSequenceNumber, $lte: watermark },
        });
        const firstMissed = await OutboxEvent.findOne({
          roomId,
          sequenceNumber: { $gt: lastSequenceNumber, $lte: watermark },
        }).sort({ sequenceNumber: 1 });

        const expectedCount = watermark - lastSequenceNumber;
        if (
          !firstMissed ||
          firstMissed.sequenceNumber !== lastSequenceNumber + 1 ||
          missedCount < expectedCount
        ) {
          await sendRoomSnapshotAndDrainBuffer(ws, roomId, watermark, 'HISTORY_UNAVAILABLE');
        } else {
          metrics.replaysStarted += 1;
          sendJson(
            ws,
            buildServerEvent({
              type: WS_SERVER_EVENT_TYPES.REPLAY_STARTED,
              roomId,
              sequenceNumber: lastSequenceNumber,
              payload: {
                roomId,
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
              roomId,
              sequenceNumber: { $gt: cursor, $lte: watermark },
            })
              .sort({ sequenceNumber: 1 })
              .limit(replayBatchSize);

            if (!batch.length) break;

            for (const evt of batch) {
              if (evt.sequenceNumber !== cursor + 1) {
                throw new Error(
                  `Sequence gap during replay for room ${roomId}: expected ${cursor + 1}, got ${evt.sequenceNumber}`
                );
              }
              sendJson(
                ws,
                buildServerEvent({
                  type: evt.eventType,
                  eventId: evt.eventId,
                  roomId,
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
              roomId,
              sequenceNumber: watermark,
              payload: {
                roomId,
                replayedCount,
                watermarkSequence: watermark,
              },
            })
          );

          const buffered = (state.bufferingChatRooms.get(roomId) || [])
            .filter((e) => Number(e.sequenceNumber || 0) > watermark)
            .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));

          state.bufferingChatRooms.delete(roomId);
          for (const ev of buffered) {
            sendJson(ws, ev);
          }

          sendJson(
            ws,
            buildServerEvent({
              type: WS_SERVER_EVENT_TYPES.SUBSCRIBED,
              roomId,
              sequenceNumber: buffered.at(-1)?.sequenceNumber ?? watermark,
              payload: {
                mode: 'REPLAYED',
                roomId,
                replayedCount,
                watermarkSequence: watermark,
              },
            })
          );
        }
      }

      broadcastToChatRoom(
        buildServerEvent({
          type: WS_SERVER_EVENT_TYPES.CHAT_USER_JOINED,
          roomId,
          payload: {
            roomId,
            onlineCount: getRoomOnlineCount(roomId),
          },
        })
      );
    } catch (err) {
      metrics.replayFailures += 1;
      state.bufferingChatRooms.delete(roomId);
      sendError(
        ws,
        'JOIN_ROOM_FAILED',
        err?.message || 'Unable to join chat room',
        null,
        roomId
      );
    }
  }

  function requireAuthenticatedSocket(ws, roomId = null) {
    const state = clientStates.get(ws);
    if (!state?.auth?.authenticated || !state?.auth?.userId) {
      sendError(
        ws,
        'UNAUTHORIZED',
        'Authentication required for this chat operation',
        null,
        roomId
      );
      return null;
    }
    return state;
  }

  async function resolveSocketUserSummary(state) {
    if (state.userSummary) return state.userSummary;
    const userDoc = await User.findById(state.auth.userId).select('username name');
    state.userSummary = {
      userId: String(state.auth.userId),
      username: userDoc?.username || userDoc?.name || 'Fan',
    };
    return state.userSummary;
  }

  async function handleContractStreamSubscribe(ws, { rawMatchId, since = null }) {
    const state = clientStates.get(ws);
    if (!state) return;

    let resolvedMatchId;
    try {
      resolvedMatchId = await resolveMatchObjectId(rawMatchId, 'matchId');
    } catch (err) {
      sendError(ws, 'INVALID_MATCH', err?.message || 'Invalid matchId');
      return;
    }

    const match = await Match.findById(resolvedMatchId);
    if (!match) {
      sendError(ws, 'MATCH_NOT_FOUND', `Match not found: ${rawMatchId}`, resolvedMatchId);
      return;
    }

    state.bufferingMatches.set(resolvedMatchId, []);
    addSocketToRoom(ws, resolvedMatchId);

    const parsedSince =
      since !== null && since !== undefined && since !== ''
        ? Number(since)
        : null;
    const hasValidSince =
      parsedSince !== null && Number.isInteger(parsedSince) && parsedSince >= 0;

    try {
      let lastSentSeq = hasValidSince ? parsedSince : 0;

      if (hasValidSince) {
        const missedBalls = await Ball.find({
          match: resolvedMatchId,
          isUndone: { $ne: true },
          sequenceNumber: { $gt: parsedSince },
        })
          .populate('striker', 'fullName shortName')
          .populate('nonStriker', 'fullName shortName')
          .populate('bowler', 'fullName shortName')
          .sort({ sequenceNumber: 1 });

        for (const ballDoc of missedBalls) {
          const obj =
            typeof ballDoc.toObject === 'function'
              ? ballDoc.toObject()
              : { ...ballDoc };
          const seqNum = Number(obj.sequenceNumber);
          if (!state.sentBallSeqs.has(seqNum)) {
            state.sentBallSeqs.add(seqNum);
            ws.send(
              JSON.stringify({
                type: 'ball',
                seq: seqNum,
                version: 1,
                matchId: resolvedMatchId,
                sequenceNumber: seqNum,
                timestamp: obj.createdAt || new Date().toISOString(),
                ball: { ...obj, seq: seqNum },
              })
            );
          }
          if (seqNum > lastSentSeq) lastSentSeq = seqNum;
        }
      } else {
        const snapshot = await buildMatchSnapshotPayload(resolvedMatchId);
        const watermark = Number(match.nextSequenceNumber) || 0;
        lastSentSeq = watermark;
        sendJson(
          ws,
          buildServerEvent({
            type: WS_SERVER_EVENT_TYPES.MATCH_SNAPSHOT,
            matchId: resolvedMatchId,
            sequenceNumber: watermark,
            payload: {
              ...snapshot,
              watermarkSequence: watermark,
              snapshotReason: 'CONTRACT_STREAM_INIT',
            },
          })
        );
      }

      const buffered = (state.bufferingMatches.get(resolvedMatchId) || [])
        .filter((e) => Number(e.sequenceNumber || 0) > lastSentSeq)
        .sort((a, b) => Number(a.sequenceNumber || 0) - Number(b.sequenceNumber || 0));
      state.bufferingMatches.delete(resolvedMatchId);

      for (const ev of buffered) {
        sendJson(ws, ev);
      }
    } catch (err) {
      state.bufferingMatches.delete(resolvedMatchId);
      sendError(
        ws,
        'REPLAY_FAILED',
        err?.message || 'Unable to stream match balls',
        resolvedMatchId
      );
    }
  }

  wss.on('connection', (ws, _req, authContext, initMeta = {}) => {
    metrics.totalConnectionsAccepted += 1;
    clientStates.set(ws, {
      clientId: crypto.randomUUID(),
      auth: authContext,
      userSummary: null,
      contractMode: Boolean(initMeta.matchId),
      sentBallSeqs: new Set(),
      subscribedMatches: new Set(),
      bufferingMatches: new Map(),
      subscribedChatRooms: new Set(),
      bufferingChatRooms: new Map(),
      sentEventIds: new Set(),
      isAlive: true,
    });
    metrics.connectedClients = wss.clients.size;

    if (initMeta.matchId) {
      handleContractStreamSubscribe(ws, {
        rawMatchId: initMeta.matchId,
        since: initMeta.since,
      }).catch(() => {});
    }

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
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        await handleJoinRoom(ws, msg);
        return;
      }

      if (msg.type === 'LEAVE_ROOM') {
        removeSocketFromChatRoom(ws, msg.roomId, { notifyLeave: true });
        ws.send(
          JSON.stringify(
            buildServerEvent({
              type: WS_SERVER_EVENT_TYPES.UNSUBSCRIBED,
              roomId: msg.roomId,
              payload: { roomId: msg.roomId, unsubscribed: true },
            })
          )
        );
        return;
      }

      if (msg.type === 'TYPING_START') {
        const state = requireAuthenticatedSocket(ws, msg.roomId);
        if (!state) return;
        const userId = String(state.auth.userId);
        const throttleKey = `${msg.roomId}:${userId}`;
        const now = Date.now();
        const lastSent = lastTypingBroadcastAt.get(throttleKey) || 0;
        const summary = await resolveSocketUserSummary(state);

        if (!typingByRoom.has(msg.roomId)) {
          typingByRoom.set(msg.roomId, new Map());
        }
        const roomTyping = typingByRoom.get(msg.roomId);
        const existing = roomTyping.get(userId);
        if (existing?.timerId) clearTimeout(existing.timerId);

        const timerId = setTimeout(() => {
          clearUserTypingInRoom(msg.roomId, userId);
        }, 4500);
        if (typeof timerId.unref === 'function') timerId.unref();

        roomTyping.set(userId, {
          userId,
          username: summary.username,
          timerId,
        });

        if (now - lastSent >= CHAT_SPAM_CONFIG.TYPING_THROTTLE_MS) {
          lastTypingBroadcastAt.set(throttleKey, now);
          emitTypingUpdate(msg.roomId);
        }
        return;
      }

      if (msg.type === 'TYPING_STOP') {
        const state = requireAuthenticatedSocket(ws, msg.roomId);
        if (!state) return;
        clearUserTypingInRoom(msg.roomId, state.auth.userId);
        return;
      }

      if (msg.type === 'SEND_MESSAGE') {
        const state = requireAuthenticatedSocket(ws, msg.roomId);
        if (!state) return;
        try {
          clearUserTypingInRoom(msg.roomId, state.auth.userId);
          await sendChatMessage({
            roomId: msg.roomId,
            userId: state.auth.userId,
            userRole: state.auth.role,
            content: msg.content,
            parentMessage: msg.parentMessage || null,
          });
        } catch (err) {
          sendError(
            ws,
            err?.statusCode === 429 ? 'RATE_LIMITED' : 'SEND_MESSAGE_FAILED',
            err?.message || 'Message rejected',
            null,
            msg.roomId
          );
        }
        return;
      }

      if (msg.type === 'EDIT_MESSAGE') {
        const state = requireAuthenticatedSocket(ws, null);
        if (!state) return;
        try {
          await editChatMessage({
            messageId: msg.messageId,
            userId: state.auth.userId,
            userRole: state.auth.role,
            content: msg.content,
          });
        } catch (err) {
          sendError(ws, 'EDIT_MESSAGE_FAILED', err?.message || 'Unable to edit message');
        }
        return;
      }

      if (msg.type === 'DELETE_MESSAGE') {
        const state = requireAuthenticatedSocket(ws, null);
        if (!state) return;
        try {
          await deleteChatMessage({
            messageId: msg.messageId,
            userId: state.auth.userId,
            userRole: state.auth.role,
          });
        } catch (err) {
          sendError(ws, 'DELETE_MESSAGE_FAILED', err?.message || 'Unable to delete message');
        }
        return;
      }

      if (msg.type === 'ADD_REACTION') {
        const state = requireAuthenticatedSocket(ws, null);
        if (!state) return;
        try {
          await addMessageReaction({
            messageId: msg.messageId,
            userId: state.auth.userId,
            reactionType: msg.reactionType,
          });
        } catch (err) {
          sendError(ws, 'ADD_REACTION_FAILED', err?.message || 'Unable to add reaction');
        }
        return;
      }

      if (msg.type === 'REMOVE_REACTION') {
        const state = requireAuthenticatedSocket(ws, null);
        if (!state) return;
        try {
          await removeMessageReaction({
            messageId: msg.messageId,
            userId: state.auth.userId,
            reactionType: msg.reactionType,
          });
        } catch (err) {
          sendError(ws, 'REMOVE_REACTION_FAILED', err?.message || 'Unable to remove reaction');
        }
        return;
      }

      if (msg.type === 'SEND_POLL_VOTE') {
        const state = requireAuthenticatedSocket(ws, null);
        if (!state) return;
        try {
          await voteInChatPoll({
            pollId: msg.pollId,
            userId: state.auth.userId,
            selectedOption: msg.selectedOption,
          });
        } catch (err) {
          sendError(ws, 'POLL_VOTE_FAILED', err?.message || 'Unable to record poll vote');
        }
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
      if (origin && allowedOrigins.size > 0 && !allowedOrigins.has(origin)) {
        metrics.rejectedOrigins += 1;
        rejectUpgrade(
          socket,
          403,
          'Forbidden',
          'Origin not permitted for WebSocket connection'
        );
        return;
      }

      const initMeta = {
        matchId: reqUrl.searchParams.get('matchId') || null,
        since: reqUrl.searchParams.get('since'),
      };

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
        wss.emit('connection', ws, req, authContext, initMeta);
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
    publishEventFn: broadcastEvent,
    metrics,
    pollIntervalMs,
  });

  if (startPublisher) {
    outboxPublisher.start();
  }

  const engineApi = {
    wss,
    metrics,
    rooms,
    chatRooms,
    getRoomOnlineCount,
    outboxPublisher,
    broadcastToMatchRoom,
    broadcastToChatRoom,
    broadcastEvent,
    close: async () => {
      activeEngines.delete(engineApi);
      clearInterval(heartbeatTimer);
      httpServer.off('upgrade', upgradeHandler);
      await pubSubAdapter.close();
      await outboxPublisher.stop();

      for (const roomMap of typingByRoom.values()) {
        for (const entry of roomMap.values()) {
          if (entry?.timerId) clearTimeout(entry.timerId);
        }
      }
      typingByRoom.clear();
      lastTypingBroadcastAt.clear();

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
      chatRooms.clear();
      clientStates.clear();
      metrics.connectedClients = 0;
    },
  };

  activeEngines.add(engineApi);

  return engineApi;
}
