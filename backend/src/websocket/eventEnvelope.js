import crypto from 'node:crypto';
import { WS_EVENT_VERSION } from '../constants/appConstants.js';

export function buildServerEvent({
  type,
  matchId = null,
  roomId = null,
  sequenceNumber = null,
  payload = {},
  eventId = crypto.randomUUID(),
  timestamp = new Date().toISOString(),
}) {
  return {
    version: WS_EVENT_VERSION,
    type,
    eventId: String(eventId),
    matchId: matchId ? String(matchId) : null,
    ...(roomId ? { roomId: String(roomId) } : {}),
    sequenceNumber:
      sequenceNumber === null || sequenceNumber === undefined
        ? null
        : Number(sequenceNumber),
    timestamp:
      timestamp instanceof Date
        ? timestamp.toISOString()
        : String(timestamp || new Date().toISOString()),
    payload: payload ?? {},
  };
}
