import { WS_SERVER_EVENT_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { ChatModerationLog } from '../models/ChatModerationLog.js';
import { ChatRoom } from '../models/ChatRoom.js';
import { MessageReport } from '../models/MessageReport.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { emitRoomOutboxEvent, formatPublicMessage } from './chatService.js';

export async function listPendingChatReports() {
  return MessageReport.find({ status: 'PENDING' })
    .populate({
      path: 'message',
      select: 'content status room sender createdAt',
      populate: { path: 'sender', select: 'name username' },
    })
    .populate('reporter', 'name username')
    .sort({ createdAt: -1 })
    .limit(100);
}

export async function listFlaggedChatMessages() {
  const docs = await ChatMessage.find({
    status: { $in: ['FLAGGED', 'HIDDEN'] },
  })
    .populate('sender', 'name username avatar role')
    .sort({ createdAt: -1 })
    .limit(100);

  return docs.map((m) => ({
    ...formatPublicMessage(m),
    moderationStatus: m.moderationStatus,
  }));
}

async function moderateMessageState({
  messageId,
  actorId,
  targetStatus,
  actionName,
  reason,
  reportId = null,
}) {
  assertValidObjectId(messageId, 'messageId');

  const result = await runInTransaction(async (session) => {
    const msgQuery = ChatMessage.findById(messageId).populate(
      'sender',
      'name username avatar favoriteTeam role'
    );
    if (session && typeof msgQuery.session === 'function') {
      msgQuery.session(session);
    }
    const msg = await msgQuery;
    if (!msg) {
      throw new ApiError('Message not found', HTTP_STATUS.NOT_FOUND);
    }

    const previousStatus = msg.status;
    msg.status = targetStatus;
    if (targetStatus === 'DELETED') {
      msg.deletedAt = new Date();
    }
    await msg.save(session ? { session } : undefined);

    await ChatModerationLog.create(
      [
        {
          message: msg._id,
          targetUser: msg.sender?._id || msg.sender,
          action: actionName,
          actor: actorId,
          reason,
          previousStatus,
          newStatus: targetStatus,
          metadata: { ...(reportId ? { reportId } : {}) },
        },
      ],
      session ? { session } : undefined
    );

    if (reportId) {
      assertValidObjectId(reportId, 'reportId');
      await MessageReport.updateOne(
        { _id: reportId },
        {
          $set: {
            status: 'ACTIONED',
            reviewedBy: actorId,
            reviewedAt: new Date(),
          },
        },
        session ? { session } : undefined
      );
    } else {
      await MessageReport.updateMany(
        { message: msg._id, status: 'PENDING' },
        {
          $set: {
            status: 'ACTIONED',
            reviewedBy: actorId,
            reviewedAt: new Date(),
          },
        },
        session ? { session } : undefined
      );
    }

    const formatted = formatPublicMessage(msg);
    await emitRoomOutboxEvent({
      roomId: msg.room,
      matchId: msg.match,
      eventType: WS_SERVER_EVENT_TYPES.CHAT_MODERATION_ACTION,
      payload: {
        action: actionName,
        messageId: String(msg._id),
        message: formatted,
        reason,
      },
      session,
    });

    return formatted;
  });

  notifyOutboxCommitted();
  return result;
}

export async function hideMessageAsModerator({ messageId, actorId, reason, reportId }) {
  return moderateMessageState({
    messageId,
    actorId,
    targetStatus: 'HIDDEN',
    actionName: 'HIDE_MESSAGE',
    reason,
    reportId,
  });
}

export async function restoreMessageAsModerator({ messageId, actorId, reason }) {
  return moderateMessageState({
    messageId,
    actorId,
    targetStatus: 'ACTIVE',
    actionName: 'RESTORE_MESSAGE',
    reason,
  });
}

export async function deleteMessageAsModerator({ messageId, actorId, reason, reportId }) {
  return moderateMessageState({
    messageId,
    actorId,
    targetStatus: 'DELETED',
    actionName: 'ADMIN_DELETE_MESSAGE',
    reason,
    reportId,
  });
}

export async function dismissReportAsModerator({ reportId, actorId, reason }) {
  assertValidObjectId(reportId, 'reportId');
  const report = await MessageReport.findById(reportId);
  if (!report) {
    throw new ApiError('Report not found', HTTP_STATUS.NOT_FOUND);
  }
  report.status = 'DISMISSED';
  report.reviewedBy = actorId;
  report.reviewedAt = new Date();
  await report.save();

  await ChatModerationLog.create({
    message: report.message,
    action: 'DISMISS_REPORT',
    actor: actorId,
    reason: reason || 'Report dismissed by moderator',
    previousStatus: 'PENDING',
    newStatus: 'DISMISSED',
  });

  return report;
}

async function setUserChatModerationState({
  targetUserId,
  actorId,
  chatStatus,
  mutedUntil = null,
  reason,
  actionName,
}) {
  assertValidObjectId(targetUserId, 'userId');
  if (String(targetUserId) === String(actorId)) {
    throw new ApiError(
      'Moderators cannot modify their own chat moderation status',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const user = await User.findById(targetUserId);
  if (!user) {
    throw new ApiError('Target user not found', HTTP_STATUS.NOT_FOUND);
  }

  const previousStatus = user.chatStatus || 'ACTIVE';
  user.chatStatus = chatStatus;
  user.mutedUntil = mutedUntil;
  user.moderationReason = chatStatus === 'ACTIVE' ? '' : reason;
  await user.save();

  await ChatModerationLog.create({
    targetUser: targetUserId,
    action: actionName,
    actor: actorId,
    reason,
    previousStatus,
    newStatus: chatStatus,
    metadata: { mutedUntil },
  });

  return {
    userId: String(user._id),
    chatStatus: user.chatStatus,
    mutedUntil: user.mutedUntil,
    moderationReason: user.moderationReason,
  };
}

export async function muteUserAsModerator({ targetUserId, actorId, durationMinutes, reason }) {
  const mutedUntil = new Date(Date.now() + Number(durationMinutes) * 60 * 1000);
  return setUserChatModerationState({
    targetUserId,
    actorId,
    chatStatus: 'MUTED',
    mutedUntil,
    reason,
    actionName: 'MUTE_USER',
  });
}

export async function unmuteUserAsModerator({ targetUserId, actorId, reason }) {
  return setUserChatModerationState({
    targetUserId,
    actorId,
    chatStatus: 'ACTIVE',
    mutedUntil: null,
    reason: reason || 'Unmuted by moderator',
    actionName: 'UNMUTE_USER',
  });
}

export async function suspendUserAsModerator({ targetUserId, actorId, reason }) {
  return setUserChatModerationState({
    targetUserId,
    actorId,
    chatStatus: 'SUSPENDED',
    mutedUntil: null,
    reason,
    actionName: 'SUSPEND_USER',
  });
}

export async function createAdminChatRoom(payload) {
  const dup = await ChatRoom.findOne({ slug: payload.slug });
  if (dup) {
    throw new ApiError(
      `Chat room with slug '${payload.slug}' already exists`,
      HTTP_STATUS.CONFLICT
    );
  }

  const created = await ChatRoom.create({
    name: payload.name,
    slug: payload.slug,
    type: payload.type,
    match: payload.match || null,
    tournament: payload.tournament || null,
    description: payload.description || '',
    isActive: true,
    isReadOnly: Boolean(payload.isReadOnly),
  });

  return created;
}

export async function listModerationAuditLogs() {
  return ChatModerationLog.find({})
    .populate('actor', 'name username role')
    .populate('targetUser', 'name username')
    .sort({ createdAt: -1 })
    .limit(100);
}
