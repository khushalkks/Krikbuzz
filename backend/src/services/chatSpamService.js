import { CHAT_SPAM_CONFIG } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * In-memory per-user and per-room anti-spam sliding window guard.
 * Note on scalability: Enforce per-node in single-instance mode; horizontal
 * multi-instance scaling should back these counters with Redis atomic scripts.
 */
export function createSpamGuard({
  maxPer10s = CHAT_SPAM_CONFIG.MAX_MESSAGES_PER_10S,
  maxPerMinute = CHAT_SPAM_CONFIG.MAX_MESSAGES_PER_MINUTE,
  identicalCooldownMs = CHAT_SPAM_CONFIG.IDENTICAL_COOLDOWN_MS,
  maxRoomPerSecond = 25,
} = {}) {
  const userTimestamps = new Map(); // userId -> number[]
  const lastMessageByUserRoom = new Map(); // `${userId}:${roomId}` -> { normalized, ts }
  const roomTimestamps = new Map(); // roomId -> number[]

  function checkAndRecord(userId, roomId, content, nowMs = Date.now()) {
    const uid = String(userId);
    const rid = String(roomId);
    const normalized = String(content || '').trim().toLowerCase().replace(/\s+/g, ' ');

    // 1. Per-user sliding windows (10s and 60s)
    const userEvents = (userTimestamps.get(uid) || []).filter(
      (t) => nowMs - t < 60000
    );
    const recent10s = userEvents.filter((t) => nowMs - t < 10000);
    if (recent10s.length >= maxPer10s) {
      throw new ApiError(
        `Slow down: maximum ${maxPer10s} messages allowed every 10 seconds.`,
        HTTP_STATUS.TOO_MANY_REQUESTS,
        { code: 'RATE_LIMIT_10S', retryAfterSeconds: 5 }
      );
    }
    if (userEvents.length >= maxPerMinute) {
      throw new ApiError(
        `Rate limit reached: maximum ${maxPerMinute} messages allowed per minute.`,
        HTTP_STATUS.TOO_MANY_REQUESTS,
        { code: 'RATE_LIMIT_60S', retryAfterSeconds: 15 }
      );
    }

    // 2. Identical repeat cooldown per user+room
    const dupKey = `${uid}:${rid}`;
    const prev = lastMessageByUserRoom.get(dupKey);
    if (
      prev &&
      prev.normalized === normalized &&
      nowMs - prev.ts < identicalCooldownMs
    ) {
      throw new ApiError(
        'Please avoid repeating the same message. Wait a few seconds before sending again.',
        HTTP_STATUS.TOO_MANY_REQUESTS,
        {
          code: 'DUPLICATE_MESSAGE_COOLDOWN',
          retryAfterSeconds: Math.ceil((identicalCooldownMs - (nowMs - prev.ts)) / 1000),
        }
      );
    }

    // 3. Per-room flood burst limit (1s window)
    const roomEvents = (roomTimestamps.get(rid) || []).filter(
      (t) => nowMs - t < 1000
    );
    if (roomEvents.length >= maxRoomPerSecond) {
      throw new ApiError(
        'Chat room is experiencing high traffic. Please retry in a moment.',
        HTTP_STATUS.TOO_MANY_REQUESTS,
        { code: 'ROOM_BURST_LIMIT', retryAfterSeconds: 2 }
      );
    }

    userEvents.push(nowMs);
    userTimestamps.set(uid, userEvents);
    lastMessageByUserRoom.set(dupKey, { normalized, ts: nowMs });
    roomEvents.push(nowMs);
    roomTimestamps.set(rid, roomEvents);
  }

  function reset() {
    userTimestamps.clear();
    lastMessageByUserRoom.clear();
    roomTimestamps.clear();
  }

  return { checkAndRecord, reset };
}

export const chatSpamService = createSpamGuard();
