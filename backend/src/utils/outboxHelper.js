import mongoose from 'mongoose';
import { OutboxEvent } from '../models/OutboxEvent.js';

export function isOutboxPersistenceAvailable() {
  return (
    mongoose.connection.readyState === 1 ||
    typeof OutboxEvent.create?.mock !== 'undefined'
  );
}

/**
 * Enqueues an OutboxEvent inside the caller's active MongoDB transaction session.
 * Events remain PENDING until the caller invokes notifyOutboxCommitted() AFTER commit.
 */
export async function enqueueOutboxEvent({
  matchId = null,
  roomId = null,
  sequenceNumber,
  eventType,
  payload = {},
  session = null,
}) {
  if (!isOutboxPersistenceAvailable()) {
    return null;
  }

  const eventId = roomId
    ? `room:${String(roomId)}:seq:${sequenceNumber}`
    : `match:${String(matchId)}:seq:${sequenceNumber}`;
  const createOpts = session ? { session } : {};

  const [created] = await OutboxEvent.create(
    [
      {
        eventId,
        matchId: matchId || null,
        roomId: roomId || null,
        sequenceNumber,
        eventType,
        payload,
        status: 'PENDING',
        createdAt: new Date(),
      },
    ],
    createOpts
  );

  return created;
}
