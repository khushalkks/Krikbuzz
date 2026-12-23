import crypto from 'node:crypto';
import { WS_LIMITS } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { WsTicket } from '../models/WsTicket.js';
import { ApiError } from '../utils/ApiError.js';

function hashTicket(rawTicket) {
  return crypto.createHash('sha256').update(String(rawTicket)).digest('hex');
}

export async function issueWsTicket(user) {
  if (!user?.id) {
    throw new ApiError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  const rawTicket = crypto.randomBytes(32).toString('hex');
  const ticketHash = hashTicket(rawTicket);
  const expiresAt = new Date(Date.now() + WS_LIMITS.TICKET_TTL_SECONDS * 1000);

  await WsTicket.create({
    ticketHash,
    userId: user.id,
    role: user.role,
    expiresAt,
    usedAt: null,
  });

  return {
    ticket: rawTicket,
    expiresInSeconds: WS_LIMITS.TICKET_TTL_SECONDS,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function consumeWsTicket(rawTicket) {
  if (!rawTicket || typeof rawTicket !== 'string' || !rawTicket.trim()) {
    throw new ApiError('WebSocket ticket is required', HTTP_STATUS.UNAUTHORIZED);
  }

  const ticketHash = hashTicket(rawTicket.trim());
  const now = new Date();

  const consumed = await WsTicket.findOneAndUpdate(
    {
      ticketHash,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: { usedAt: now },
    },
    { new: true }
  );

  if (!consumed) {
    throw new ApiError(
      'Invalid, expired, or already used WebSocket ticket',
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  return {
    userId: String(consumed.userId),
    role: consumed.role,
    authenticated: true,
  };
}
