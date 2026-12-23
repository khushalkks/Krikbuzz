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

