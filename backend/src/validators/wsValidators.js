import { z } from 'zod';
import {
  CHAT_REACTION_TYPES,
  CHAT_SPAM_CONFIG,
} from '../constants/appConstants.js';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid MongoDB ObjectId');

export const wsSubscribeMessageSchema = z.object({
  type: z.literal('SUBSCRIBE_MATCH'),
  matchId: objectIdString,
  lastSequenceNumber: z.number().int().min(0).optional(),
});

export const wsUnsubscribeMessageSchema = z.object({
  type: z.literal('UNSUBSCRIBE_MATCH'),
  matchId: objectIdString,
});

export const wsPingMessageSchema = z.object({
  type: z.literal('PING'),
});

export const wsJoinRoomSchema = z.object({
  type: z.literal('JOIN_ROOM'),
  roomId: objectIdString,
  lastSequenceNumber: z.number().int().min(0).optional(),
});

export const wsLeaveRoomSchema = z.object({
  type: z.literal('LEAVE_ROOM'),
  roomId: objectIdString,
});

export const wsSendMessageSchema = z.object({
  type: z.literal('SEND_MESSAGE'),
  roomId: objectIdString,
  content: z.string().trim().min(1).max(CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH),
  parentMessage: objectIdString.nullable().optional(),
});

export const wsEditMessageSchema = z.object({
  type: z.literal('EDIT_MESSAGE'),
  messageId: objectIdString,
  content: z.string().trim().min(1).max(CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH),
});

export const wsDeleteMessageSchema = z.object({
  type: z.literal('DELETE_MESSAGE'),
  messageId: objectIdString,
});

export const wsAddReactionSchema = z.object({
  type: z.literal('ADD_REACTION'),
  messageId: objectIdString,
  reactionType: z.enum(CHAT_REACTION_TYPES),
});

export const wsRemoveReactionSchema = z.object({
  type: z.literal('REMOVE_REACTION'),
  messageId: objectIdString,
  reactionType: z.enum(CHAT_REACTION_TYPES),
});

export const wsTypingStartSchema = z.object({
  type: z.literal('TYPING_START'),
  roomId: objectIdString,
});

export const wsTypingStopSchema = z.object({
  type: z.literal('TYPING_STOP'),
  roomId: objectIdString,
});

export const wsSendPollVoteSchema = z.object({
  type: z.literal('SEND_POLL_VOTE'),
  pollId: objectIdString,
  selectedOption: z.string().trim().min(1).max(60),
});

export const wsClientMessageSchema = z.discriminatedUnion('type', [
  wsSubscribeMessageSchema,
  wsUnsubscribeMessageSchema,
  wsPingMessageSchema,
  wsJoinRoomSchema,
  wsLeaveRoomSchema,
  wsSendMessageSchema,
  wsEditMessageSchema,
  wsDeleteMessageSchema,
  wsAddReactionSchema,
  wsRemoveReactionSchema,
  wsTypingStartSchema,
  wsTypingStopSchema,
  wsSendPollVoteSchema,
]);
