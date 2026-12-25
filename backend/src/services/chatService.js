import {
  CHAT_REACTION_TYPES,
  CHAT_SPAM_CONFIG,
  USER_ROLES,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { ChatModerationLog } from '../models/ChatModerationLog.js';
import { ChatRoom } from '../models/ChatRoom.js';
import { Match } from '../models/Match.js';
import { MessageReaction } from '../models/MessageReaction.js';
import { MessageReport } from '../models/MessageReport.js';
import { Tournament } from '../models/Tournament.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import {
  extractMentions,
  moderateChatMessage,
  sanitizePlainText,
} from './chatModerationService.js';
import { chatSpamService } from './chatSpamService.js';

function isModeratorOrAdmin(role) {
  return role === USER_ROLES.ADMIN || role === USER_ROLES.MODERATOR;
}

export function formatPublicSender(userDoc) {
  if (!userDoc) return { id: null, username: 'fan', name: 'Cricket Fan', avatar: '', favoriteTeam: '', role: 'USER' };
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  return {
    id: String(obj._id || obj.id),
    username: obj.username || '',
    name: obj.name || obj.username || 'Cricket Fan',
    avatar: obj.avatar || '',
    favoriteTeam: obj.favoriteTeam || '',
    role: obj.role || 'USER',
  };
}

export function formatPublicMessage(msgDoc, parentDoc = null) {
  const obj = typeof msgDoc.toObject === 'function' ? msgDoc.toObject() : { ...msgDoc };
  const isHidden = obj.status === 'HIDDEN';
  const isDeleted = obj.status === 'DELETED';
  const safeContent = isDeleted
    ? '[Message deleted]'
    : isHidden
      ? '[Message hidden by moderator]'
      : obj.content;

  let parentPreview = null;
  const rawParent = parentDoc || (obj.parentMessage && typeof obj.parentMessage === 'object' ? obj.parentMessage : null);
  if (rawParent && rawParent._id) {
    const pDeleted = rawParent.status === 'DELETED';
    const pHidden = rawParent.status === 'HIDDEN';
    const pSender = rawParent.sender && typeof rawParent.sender === 'object' ? rawParent.sender : null;
    parentPreview = {
      id: String(rawParent._id),
      senderName: pSender?.name || pSender?.username || 'Cricket Fan',
      content: pDeleted
        ? '[Message deleted]'
        : pHidden
          ? '[Message hidden by moderator]'
          : String(rawParent.content || '').slice(0, 120),
      status: rawParent.status,
    };
  } else if (obj.parentMessage) {
    parentPreview = { id: String(obj.parentMessage), content: '', status: 'ACTIVE' };
  }

  return {
    id: String(obj._id),
    roomId: String(obj.room?._id || obj.room),
    matchId: obj.match ? String(obj.match) : null,
    tournamentId: obj.tournament ? String(obj.tournament) : null,
    sender: formatPublicSender(obj.sender),
    content: safeContent,
    messageType: obj.messageType || 'TEXT',
    parentMessage: parentPreview,
    mentions: obj.mentions || [],
    status: obj.status || 'ACTIVE',
    reactionsSummary: obj.reactionsSummary || {
      LIKE: 0,
      LOVE: 0,
      LAUGH: 0,
      FIRE: 0,
      SAD: 0,
      WOW: 0,
    },
    sequenceNumber: obj.sequenceNumber ?? 0,
    editedAt: obj.editedAt || null,
    deletedAt: obj.deletedAt || null,
    createdAt: obj.createdAt,
  };
}

export async function emitRoomOutboxEvent({
  roomId,
  matchId = null,
  eventType,
  payload,
  session = null,
}) {
  const updatedRoom = await ChatRoom.findOneAndUpdate(
    { _id: roomId },
    { $inc: { nextSequenceNumber: 1 } },
    { new: true, ...(session ? { session } : {}) }
  );
  if (!updatedRoom) return null;

  return {
    sequenceNumber: updatedRoom.nextSequenceNumber,
    outbox: await enqueueOutboxEvent({
      roomId,
      matchId: null,
      sequenceNumber: updatedRoom.nextSequenceNumber,
      eventType,
      payload: { ...payload, ...(matchId ? { matchId: String(matchId) } : {}) },
      session,
    }),
  };
}

/**
 * Verifies user's chat participation status directly from User collection.
 * Expired temporary mutes automatically lift and allow participation.
 */
export async function assertUserCanChat(userId, session = null) {
  const query = User.findById(userId);
  if (session && typeof query.session === 'function') query.session(session);
  const user = await query;
  if (!user) {
    throw new ApiError('Authenticated user not found', HTTP_STATUS.UNAUTHORIZED);
  }

  if (user.chatStatus === 'SUSPENDED') {
    throw new ApiError(
      user.moderationReason || 'Your chat privileges have been suspended by a moderator.',
      HTTP_STATUS.FORBIDDEN,
      { code: 'USER_SUSPENDED' }
    );
  }

  if (user.chatStatus === 'MUTED') {
    const now = new Date();
    if (user.mutedUntil && now >= new Date(user.mutedUntil)) {
      user.chatStatus = 'ACTIVE';
      user.mutedUntil = null;
      user.moderationReason = '';
      await user.save(session ? { session } : undefined);
    } else {
      throw new ApiError(
        `You are temporarily muted${user.mutedUntil ? ` until ${new Date(user.mutedUntil).toISOString()}` : ''}. ${user.moderationReason || ''}`.trim(),
        HTTP_STATUS.FORBIDDEN,
        { code: 'USER_MUTED', mutedUntil: user.mutedUntil }
      );
    }
  }

  return user;
}

export async function ensureDefaultChatRooms() {
  const existingGeneral = await ChatRoom.findOne({ slug: 'general-fan-zone' });
  if (!existingGeneral) {
    try {
      await ChatRoom.create({
        name: 'General Cricket Lounge',
        slug: 'general-fan-zone',
        type: 'GENERAL_FAN_ZONE',
        description: 'Open discussion across all series, players, and match tactics.',
        isActive: true,
        isReadOnly: false,
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }

  const liveOrUpcoming = await Match.find({
    status: { $in: ['LIVE', 'UPCOMING'] },
  }).limit(10);

  for (const m of liveOrUpcoming) {
    const existing = await ChatRoom.findOne({ type: 'MATCH_ROOM', match: m._id });
    if (!existing) {
      try {
        await ChatRoom.create({
          name: `${m.shortTitle || m.title} Fan Room`,
          slug: `match-${String(m._id)}`,
          type: 'MATCH_ROOM',
          match: m._id,
          tournament: m.tournament || null,
          description: `Live supporter discussion for ${m.title}.`,
          isActive: true,
          isReadOnly: false,
        });
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }

  const activeTournaments = await Tournament.find({
    status: { $in: ['LIVE', 'UPCOMING'] },
  }).limit(6);

  for (const t of activeTournaments) {
    const existing = await ChatRoom.findOne({
      type: 'TOURNAMENT_ROOM',
      tournament: t._id,
    });
    if (!existing) {
      try {
        await ChatRoom.create({
          name: `${t.name} Lounge`,
          slug: `tournament-${String(t._id)}`,
          type: 'TOURNAMENT_ROOM',
          tournament: t._id,
          description: `Tournament-wide standings and banter for ${t.name}.`,
          isActive: true,
          isReadOnly: false,
        });
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }

  return ChatRoom.find({ isActive: true }).sort({ type: 1, createdAt: 1 });
}

export async function listPublicChatRooms(presenceGetter = null) {
  const rooms = await ensureDefaultChatRooms();
  return rooms.map((r) => {
    const obj = typeof r.toObject === 'function' ? r.toObject() : { ...r };
    const id = String(obj._id);
    return {
      ...obj,
      id,
      onlineCount:
        typeof presenceGetter === 'function' ? presenceGetter(id) : 0,
    };
  });
}

export async function getChatRoomDetails(roomId, presenceGetter = null) {
  assertValidObjectId(roomId, 'roomId');
  const room = await ChatRoom.findById(roomId);
  if (!room) {
    throw new ApiError('Chat room not found', HTTP_STATUS.NOT_FOUND);
  }
  const obj = typeof room.toObject === 'function' ? room.toObject() : { ...room };
  return {
    ...obj,
    id: String(obj._id),
    onlineCount:
      typeof presenceGetter === 'function' ? presenceGetter(String(obj._id)) : 0,
  };
}

export async function getRoomMessagesHistory(
  roomId,
  { cursor = null, limit = 30 } = {}
) {
  assertValidObjectId(roomId, 'roomId');
  const room = await ChatRoom.findById(roomId);
  if (!room) {
    throw new ApiError('Chat room not found', HTTP_STATUS.NOT_FOUND);
  }
  if (!room.isActive) {
    throw new ApiError('Chat room is closed', HTTP_STATUS.FORBIDDEN);
  }

  if (cursor) {
    assertValidObjectId(cursor, 'cursor');
  }

  const filter = {
    room: roomId,
    status: { $in: ['ACTIVE', 'HIDDEN', 'DELETED'] },
    ...(cursor ? { _id: { $lt: cursor } } : {}),
  };

  const rows = await ChatMessage.find(filter)
    .populate('sender', 'name username avatar favoriteTeam role')
    .populate({
      path: 'parentMessage',
      select: 'content status sender',
      populate: { path: 'sender', select: 'name username' },
    })
    .sort({ _id: -1 })
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const pageDocs = hasMore ? rows.slice(0, limit) : rows;
  // Chronological oldest -> newest for UI stream rendering
  const chronological = [...pageDocs].reverse();
  const nextCursor = hasMore ? String(pageDocs[pageDocs.length - 1]._id) : null;

  return {
    room: typeof room.toObject === 'function' ? room.toObject() : room,
    messages: chronological.map((m) => formatPublicMessage(m)),
    nextCursor,
    hasMore,
  };
}

export async function sendChatMessage({
  roomId,
  userId,
  userRole,
  content,
  parentMessage = null,
  messageType = 'TEXT',
  moderationOptions = {},
  blockStatusCode = HTTP_STATUS.BAD_REQUEST,
}) {
  assertValidObjectId(roomId, 'roomId');
  if (parentMessage) {
    assertValidObjectId(parentMessage, 'parentMessage');
  }

  if (messageType === 'ANNOUNCEMENT' && !isModeratorOrAdmin(userRole)) {
    throw new ApiError(
      'Only moderators or administrators can post announcements',
      HTTP_STATUS.FORBIDDEN
    );
  }

  const cleanContent = sanitizePlainText(content);
  const room = await ChatRoom.findById(roomId);
  if (!room || !room.isActive) {
    throw new ApiError('Chat room not found or inactive', HTTP_STATUS.NOT_FOUND);
  }
  if (room.isReadOnly && !isModeratorOrAdmin(userRole)) {
    throw new ApiError(
      'This chat room is currently in read-only mode',
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Enforce server-side user chat status (ACTIVE vs MUTED/SUSPENDED)
  const senderDoc = await assertUserCanChat(userId);

  // Enforce anti-spam & rate limits BEFORE AI moderation
  if (!isModeratorOrAdmin(userRole)) {
    chatSpamService.checkAndRecord(userId, roomId, cleanContent);
  }

  // Validate reply parent belongs to same room
  let parentDoc = null;
  if (parentMessage) {
    parentDoc = await ChatMessage.findById(parentMessage).populate(
      'sender',
      'name username'
    );
    if (!parentDoc || String(parentDoc.room) !== String(roomId)) {
      throw new ApiError(
        'Parent message does not belong to this chat room',
        HTTP_STATUS.BAD_REQUEST
      );
    }
  }

  // Resolve validated @mentions (no private data exposed)
  const mentionNames = extractMentions(cleanContent);
  let resolvedMentions = [];
  if (mentionNames.length > 0 && mentionNames.length <= CHAT_SPAM_CONFIG.MAX_MENTIONS_PER_MESSAGE) {
    const mentionedUsers = await User.find({
      username: { $in: mentionNames },
    }).select('_id username');
    resolvedMentions = mentionedUsers.map((u) => ({
      userId: u._id,
      username: u.username,
    }));
  }

  // Layered AI + Deterministic Moderation
  const moderationResult = await moderateChatMessage(
    cleanContent,
    moderationOptions
  );

  if (moderationResult.decision === 'BLOCK') {
    await ChatModerationLog.create({
      targetUser: userId,
      action: 'AUTO_BLOCKED',
      actor: userId,
      reason: moderationResult.reason,
      previousStatus: 'ACTIVE',
      newStatus: 'BLOCKED',
      metadata: {
        category: moderationResult.category,
        severity: moderationResult.severity,
        source: moderationResult.source,
      },
    });
    throw new ApiError(
      moderationResult.reason || 'Message blocked by chat safety policy.',
      blockStatusCode,
      {
        code: 'MODERATION_BLOCKED',
        category: moderationResult.category,
      }
    );
  }

  const isFlagged =
    moderationResult.decision === 'FLAG' || moderationResult.decision === 'REVIEW';
  const initialStatus = isFlagged ? 'FLAGGED' : 'ACTIVE';

  const result = await runInTransaction(async (session) => {
    const createOpts = session ? { session } : undefined;
    const [created] = await ChatMessage.create(
      [
        {
          room: roomId,
          match: room.match || null,
          tournament: room.tournament || null,
          sender: userId,
          content: cleanContent,
          messageType,
          parentMessage: parentMessage || null,
          mentions: resolvedMentions,
          status: initialStatus,
          moderationStatus: moderationResult,
        },
      ],
      createOpts
    );

    const populatedSender = formatPublicSender(senderDoc);
    const outboxType = isFlagged
      ? WS_SERVER_EVENT_TYPES.CHAT_MESSAGE_FLAGGED
      : messageType === 'ANNOUNCEMENT'
        ? WS_SERVER_EVENT_TYPES.CHAT_ANNOUNCEMENT_CREATED
        : WS_SERVER_EVENT_TYPES.CHAT_MESSAGE_CREATED;

    const hydratedMessage = formatPublicMessage(
      {
        ...(typeof created.toObject === 'function' ? created.toObject() : created),
        sender: populatedSender,
      },
      parentDoc
    );

    const emitted = await emitRoomOutboxEvent({
      roomId,
      matchId: room.match,
      eventType: outboxType,
      payload: {
        message: hydratedMessage,
        ...(isFlagged
          ? {
              moderationReason: moderationResult.reason,
              category: moderationResult.category,
            }
          : {}),
      },
      session,
    });

    if (emitted?.sequenceNumber) {
      created.sequenceNumber = emitted.sequenceNumber;
      await created.save(session ? { session } : undefined);
      hydratedMessage.sequenceNumber = emitted.sequenceNumber;
    }

    if (isFlagged) {
      await ChatModerationLog.create(
        [
          {
            message: created._id,
            targetUser: userId,
            action: 'AUTO_FLAGGED',
            actor: userId,
            reason: moderationResult.reason,
            previousStatus: 'ACTIVE',
            newStatus: 'FLAGGED',
            metadata: moderationResult,
          },
        ],
        createOpts
      );
    }

    return {
      message: hydratedMessage,
      moderation: moderationResult,
    };
  });

  notifyOutboxCommitted();
  return result;
}

export async function editChatMessage({ messageId, userId, userRole, content }) {
  assertValidObjectId(messageId, 'messageId');
  const cleanContent = sanitizePlainText(content);

  const msg = await ChatMessage.findById(messageId).populate(
    'sender',
    'name username avatar favoriteTeam role'
  );
  if (!msg) {
    throw new ApiError('Message not found', HTTP_STATUS.NOT_FOUND);
  }
  const senderId = String(msg.sender?._id || msg.sender);
  if (senderId !== String(userId) && !isModeratorOrAdmin(userRole)) {
    throw new ApiError(
      'You can only edit your own messages',
      HTTP_STATUS.FORBIDDEN
    );
  }
  if (msg.status === 'DELETED' || msg.status === 'HIDDEN') {
    throw new ApiError(
      'Deleted or hidden messages cannot be edited',
      HTTP_STATUS.CONFLICT
    );
  }

  const ageMs = Date.now() - new Date(msg.createdAt).getTime();
  if (
    ageMs > CHAT_SPAM_CONFIG.EDIT_WINDOW_MINUTES * 60 * 1000 &&
    !isModeratorOrAdmin(userRole)
  ) {
    throw new ApiError(
      `Edit window of ${CHAT_SPAM_CONFIG.EDIT_WINDOW_MINUTES} minutes has expired`,
      HTTP_STATUS.FORBIDDEN
    );
  }

  const moderationResult = await moderateChatMessage(cleanContent);
  if (moderationResult.decision === 'BLOCK') {
    throw new ApiError(
      moderationResult.reason || 'Edited content violates chat safety rules.',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const result = await runInTransaction(async (session) => {
    msg.content = cleanContent;
    msg.editedAt = new Date();
    msg.moderationStatus = moderationResult;
    if (
      moderationResult.decision === 'FLAG' ||
      moderationResult.decision === 'REVIEW'
    ) {
      msg.status = 'FLAGGED';
    }
    await msg.save(session ? { session } : undefined);

    const formatted = formatPublicMessage(msg);
    await emitRoomOutboxEvent({
      roomId: msg.room,
      matchId: msg.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_MESSAGE_UPDATED,
      payload: { message: formatted },
      session,
    });

    return formatted;
  });

  notifyOutboxCommitted();
  return result;
}

export async function deleteChatMessage({ messageId, userId, userRole }) {
  assertValidObjectId(messageId, 'messageId');
  const msg = await ChatMessage.findById(messageId).populate(
    'sender',
    'name username avatar favoriteTeam role'
  );
  if (!msg) {
    throw new ApiError('Message not found', HTTP_STATUS.NOT_FOUND);
  }

  const senderId = String(msg.sender?._id || msg.sender);
  if (senderId !== String(userId) && !isModeratorOrAdmin(userRole)) {
    throw new ApiError(
      'You can only delete your own messages',
      HTTP_STATUS.FORBIDDEN
    );
  }

  if (msg.status === 'DELETED') {
    return formatPublicMessage(msg);
  }

  const result = await runInTransaction(async (session) => {
    const prevStatus = msg.status;
    msg.status = 'DELETED';
    msg.deletedAt = new Date();
    await msg.save(session ? { session } : undefined);

    await ChatModerationLog.create(
      [
        {
          message: msg._id,
          targetUser: senderId,
          action: 'MESSAGE_DELETED',
          actor: userId,
          reason:
            senderId === String(userId)
              ? 'Deleted by author'
              : 'Deleted by moderator',
          previousStatus: prevStatus,
          newStatus: 'DELETED',
        },
      ],
      session ? { session } : undefined
    );

    const formatted = formatPublicMessage(msg);
    await emitRoomOutboxEvent({
      roomId: msg.room,
      matchId: msg.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_MESSAGE_DELETED,
      payload: { message: formatted, messageId: String(msg._id) },
      session,
    });

    return formatted;
  });

  notifyOutboxCommitted();
  return result;
}

async function recomputeReactionsSummary(messageId, session = null) {
  const query = MessageReaction.find({ message: messageId });
  if (session && typeof query.session === 'function') query.session(session);
  const all = await query;

  const summary = { LIKE: 0, LOVE: 0, LAUGH: 0, FIRE: 0, SAD: 0, WOW: 0 };
  for (const r of all) {
    if (summary[r.reactionType] !== undefined) {
      summary[r.reactionType] += 1;
    }
  }
  return summary;
}

export async function addMessageReaction({ messageId, userId, reactionType }) {
  assertValidObjectId(messageId, 'messageId');
  if (!CHAT_REACTION_TYPES.includes(reactionType)) {
    throw new ApiError('Unsupported reactionType', HTTP_STATUS.BAD_REQUEST);
  }

  await assertUserCanChat(userId);
  const msg = await ChatMessage.findById(messageId);
  if (!msg || msg.status === 'DELETED' || msg.status === 'HIDDEN') {
    throw new ApiError('Message not found or unavailable', HTTP_STATUS.NOT_FOUND);
  }

  const existing = await MessageReaction.findOne({
    message: messageId,
    user: userId,
    reactionType,
  });
  if (existing) {
    throw new ApiError(
      'You have already added this reaction',
      HTTP_STATUS.CONFLICT
    );
  }

  const result = await runInTransaction(async (session) => {
    try {
      await MessageReaction.create(
        [{ message: messageId, user: userId, reactionType }],
        session ? { session } : undefined
      );
    } catch (err) {
      if (err?.code === 11000) {
        throw new ApiError(
          'You have already added this reaction',
          HTTP_STATUS.CONFLICT
        );
      }
      throw err;
    }

    const summary = await recomputeReactionsSummary(messageId, session);
    msg.reactionsSummary = summary;
    await msg.save(session ? { session } : undefined);

    await emitRoomOutboxEvent({
      roomId: msg.room,
      matchId: msg.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_REACTION_UPDATED,
      payload: {
        messageId: String(msg._id),
        reactionsSummary: summary,
      },
      session,
    });

    return { messageId: String(msg._id), reactionsSummary: summary };
  });

  notifyOutboxCommitted();
  return result;
}

export async function removeMessageReaction({ messageId, userId, reactionType }) {
  assertValidObjectId(messageId, 'messageId');
  if (!CHAT_REACTION_TYPES.includes(reactionType)) {
    throw new ApiError('Unsupported reactionType', HTTP_STATUS.BAD_REQUEST);
  }

  const msg = await ChatMessage.findById(messageId);
  if (!msg) {
    throw new ApiError('Message not found', HTTP_STATUS.NOT_FOUND);
  }

  const existing = await MessageReaction.findOne({
    message: messageId,
    user: userId,
    reactionType,
  });
  if (!existing) {
    throw new ApiError('Reaction not found', HTTP_STATUS.NOT_FOUND);
  }

  const result = await runInTransaction(async (session) => {
    await MessageReaction.deleteOne(
      { _id: existing._id },
      session ? { session } : undefined
    );

    const summary = await recomputeReactionsSummary(messageId, session);
    msg.reactionsSummary = summary;
    await msg.save(session ? { session } : undefined);

    await emitRoomOutboxEvent({
      roomId: msg.room,
      matchId: msg.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_REACTION_UPDATED,
      payload: {
        messageId: String(msg._id),
        reactionsSummary: summary,
      },
      session,
    });

    return { messageId: String(msg._id), reactionsSummary: summary };
  });

  notifyOutboxCommitted();
  return result;
}

export async function reportChatMessage({
  messageId,
  reporterId,
  reason,
  description = '',
}) {
  assertValidObjectId(messageId, 'messageId');
  const msg = await ChatMessage.findById(messageId);
  if (!msg || msg.status === 'DELETED') {
    throw new ApiError('Message not found', HTTP_STATUS.NOT_FOUND);
  }

  const duplicate = await MessageReport.findOne({
    message: messageId,
    reporter: reporterId,
    status: 'PENDING',
  });
  if (duplicate) {
    throw new ApiError(
      'You already have a pending report for this message',
      HTTP_STATUS.CONFLICT
    );
  }

  const created = await MessageReport.create({
    message: messageId,
    reporter: reporterId,
    reason,
    description: sanitizePlainText(description),
    status: 'PENDING',
  });

  if (msg.status === 'ACTIVE') {
    msg.status = 'FLAGGED';
    await msg.save();
  }

  await ChatModerationLog.create({
    message: messageId,
    targetUser: msg.sender,
    action: 'MESSAGE_REPORTED',
    actor: reporterId,
    reason: `${reason}${description ? `: ${description}` : ''}`,
    previousStatus: 'ACTIVE',
    newStatus: 'FLAGGED',
  });

  await emitRoomOutboxEvent({
    roomId: msg.room,
    matchId: msg.match,
    eventType: WS_SERVER_EVENT_TYPES.CHAT_MESSAGE_FLAGGED,
    payload: {
      messageId: String(msg._id),
      reportId: String(created._id),
      reason,
    },
  });
  notifyOutboxCommitted();

  return created;
}

/**
 * Resolves or auto-provisions the Match chat room and submits a fan message,
 * enforcing HTTP 422 on AI/policy moderation blocks for the match-chat contract.
 */
export async function sendMatchChatMessage({
  matchId,
  userId,
  userRole,
  text,
  moderationOptions = {},
}) {
  assertValidObjectId(matchId, 'matchId');
  const match = await Match.findById(matchId);
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  let room = await ChatRoom.findOne({ type: 'MATCH_ROOM', match: matchId });
  if (!room) {
    try {
      room = await ChatRoom.create({
        name: `${match.shortTitle || match.title} Fan Room`,
        slug: `match-${String(match._id)}`,
        type: 'MATCH_ROOM',
        match: match._id,
        tournament: match.tournament || null,
        description: `Live supporter discussion for ${match.title}.`,
        isActive: true,
        isReadOnly: false,
      });
    } catch (err) {
      if (err?.code === 11000) {
        room = await ChatRoom.findOne({ type: 'MATCH_ROOM', match: matchId });
      } else {
        throw err;
      }
    }
  }

  return sendChatMessage({
    roomId: String(room._id),
    userId,
    userRole,
    content: text,
    moderationOptions,
    blockStatusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
  });
}
