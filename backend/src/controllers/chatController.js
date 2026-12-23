import { CHAT_REACTION_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { User } from '../models/User.js';
import {
  createAdminChatRoom,
  deleteMessageAsModerator,
  dismissReportAsModerator,
  hideMessageAsModerator,
  listFlaggedChatMessages,
  listModerationAuditLogs,
  listPendingChatReports,
  muteUserAsModerator,
  restoreMessageAsModerator,
  suspendUserAsModerator,
  unmuteUserAsModerator,
} from '../services/chatAdminService.js';
import {
  createChatPoll,
  listRoomPolls,
  voteInChatPoll,
} from '../services/chatPollService.js';
import {
  addMessageReaction,
  deleteChatMessage,
  editChatMessage,
  getChatRoomDetails,
  getRoomMessagesHistory,
  listPublicChatRooms,
  removeMessageReaction,
  reportChatMessage,
  sendChatMessage,
} from '../services/chatService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getActiveRoomOnlineCount } from '../websocket/wsServer.js';

export const listChatRoomsHandler = asyncHandler(async (_req, res) => {
  const rooms = await listPublicChatRooms(getActiveRoomOnlineCount);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    rooms,
  });
});

export const getChatRoomHandler = asyncHandler(async (req, res) => {
  const room = await getChatRoomDetails(
    req.params.roomId,
    getActiveRoomOnlineCount
  );
  res.status(HTTP_STATUS.OK).json({
    success: true,
    room,
  });
});

export const getRoomMessagesHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getRoomMessagesHistory(req.params.roomId, {
    cursor: query.cursor || null,
    limit: query.limit ? Number(query.limit) : 30,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    room: result.room,
    messages: result.messages,
    nextCursor: result.nextCursor,
    hasMore: result.hasMore,
  });
});

export const postChatMessageHandler = asyncHandler(async (req, res) => {
  const result = await sendChatMessage({
    roomId: req.params.roomId,
    userId: req.user.id,
    userRole: req.user.role,
    content: req.body.content,
    parentMessage: req.body.parentMessage || null,
    messageType: req.body.messageType || 'TEXT',
  });

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: result.message,
    moderation: result.moderation,
  });
});

export const patchChatMessageHandler = asyncHandler(async (req, res) => {
  const updated = await editChatMessage({
    messageId: req.params.messageId,
    userId: req.user.id,
    userRole: req.user.role,
    content: req.body.content,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: updated,
  });
});

export const deleteChatMessageHandler = asyncHandler(async (req, res) => {
  const deleted = await deleteChatMessage({
    messageId: req.params.messageId,
    userId: req.user.id,
    userRole: req.user.role,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: deleted,
  });
});

export const postMessageReactionHandler = asyncHandler(async (req, res) => {
  const result = await addMessageReaction({
    messageId: req.params.messageId,
    userId: req.user.id,
    reactionType: req.body.reactionType,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const deleteMessageReactionHandler = asyncHandler(async (req, res) => {
  const reactionType = String(req.params.reactionType || '').toUpperCase();
  if (!CHAT_REACTION_TYPES.includes(reactionType)) {
    throw new ApiError(
      `Invalid reaction type. Must be one of: ${CHAT_REACTION_TYPES.join(', ')}`,
      HTTP_STATUS.BAD_REQUEST
    );
  }
  const result = await removeMessageReaction({
    messageId: req.params.messageId,
    userId: req.user.id,
    reactionType,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const postReportMessageHandler = asyncHandler(async (req, res) => {
  const report = await reportChatMessage({
    messageId: req.params.messageId,
    reporterId: req.user.id,
    reason: req.body.reason,
    description: req.body.description || '',
  });
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    report,
  });
});

export const getRoomPollsHandler = asyncHandler(async (req, res) => {
  const polls = await listRoomPolls(req.params.roomId, req.user?.id || null);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    polls,
  });
});

export const postPollVoteHandler = asyncHandler(async (req, res) => {
  const result = await voteInChatPoll({
    pollId: req.params.pollId,
    userId: req.user.id,
    selectedOption: req.body.selectedOption,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    poll: result.poll,
    userVote: result.userVote,
  });
});

export const getMyChatStatusHandler = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select(
    'chatStatus mutedUntil moderationReason'
  );
  if (!user) {
    throw new ApiError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  let chatStatus = user.chatStatus || 'ACTIVE';
  let mutedUntil = user.mutedUntil || null;
  let moderationReason = user.moderationReason || '';

  if (
    chatStatus === 'MUTED' &&
    mutedUntil &&
    Date.now() >= new Date(mutedUntil).getTime()
  ) {
    user.chatStatus = 'ACTIVE';
    user.mutedUntil = null;
    user.moderationReason = '';
    await user.save();
    chatStatus = 'ACTIVE';
    mutedUntil = null;
    moderationReason = '';
  }

  res.status(HTTP_STATUS.OK).json({
    success: true,
    status: {
      chatStatus,
      mutedUntil,
      moderationReason,
    },
  });
});

// ======================== Admin / Moderator Handlers ========================

export const getPendingReportsHandler = asyncHandler(async (_req, res) => {
  const reports = await listPendingChatReports();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    reports,
  });
});

export const getFlaggedMessagesHandler = asyncHandler(async (_req, res) => {
  const messages = await listFlaggedChatMessages();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    messages,
  });
});

export const getModerationAuditLogsHandler = asyncHandler(async (_req, res) => {
  const logs = await listModerationAuditLogs();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    logs,
  });
});

export const postAdminCreateRoomHandler = asyncHandler(async (req, res) => {
  const room = await createAdminChatRoom(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    room,
  });
});

export const postAdminCreatePollHandler = asyncHandler(async (req, res) => {
  const poll = await createChatPoll({
    ...req.body,
    actorId: req.user.id,
  });
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    poll,
  });
});

export const postHideMessageHandler = asyncHandler(async (req, res) => {
  const message = await hideMessageAsModerator({
    messageId: req.params.messageId,
    actorId: req.user.id,
    reason: req.body.reason,
    reportId: req.body.reportId || null,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message,
  });
});

export const postRestoreMessageHandler = asyncHandler(async (req, res) => {
  const message = await restoreMessageAsModerator({
    messageId: req.params.messageId,
    actorId: req.user.id,
    reason: req.body.reason,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message,
  });
});

export const deleteAdminMessageHandler = asyncHandler(async (req, res) => {
  const message = await deleteMessageAsModerator({
    messageId: req.params.messageId,
    actorId: req.user.id,
    reason: req.body?.reason || 'Deleted by moderator',
    reportId: req.body?.reportId || null,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message,
  });
});

export const postDismissReportHandler = asyncHandler(async (req, res) => {
  const report = await dismissReportAsModerator({
    reportId: req.params.reportId,
    actorId: req.user.id,
    reason: req.body.reason,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    report,
  });
});

export const postMuteUserHandler = asyncHandler(async (req, res) => {
  const moderation = await muteUserAsModerator({
    targetUserId: req.params.userId,
    actorId: req.user.id,
    durationMinutes: req.body.durationMinutes,
    reason: req.body.reason,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    moderation,
  });
});

export const postUnmuteUserHandler = asyncHandler(async (req, res) => {
  const moderation = await unmuteUserAsModerator({
    targetUserId: req.params.userId,
    actorId: req.user.id,
    reason: req.body.reason,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    moderation,
  });
});

export const postSuspendUserHandler = asyncHandler(async (req, res) => {
  const moderation = await suspendUserAsModerator({
    targetUserId: req.params.userId,
    actorId: req.user.id,
    reason: req.body.reason,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    moderation,
  });
});
