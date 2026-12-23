import { z } from 'zod';
import {
  CHAT_MESSAGE_TYPES,
  CHAT_REACTION_TYPES,
  CHAT_ROOM_TYPES,
  CHAT_SPAM_CONFIG,
  REPORT_REASONS,
} from '../constants/appConstants.js';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const messageHistoryQuerySchema = z.object({
  cursor: objectIdString.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export const createChatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(
      CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH,
      `Message cannot exceed ${CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH} characters`
    ),
  parentMessage: objectIdString.nullable().optional().default(null),
  messageType: z.enum(['TEXT', 'ANNOUNCEMENT']).optional().default('TEXT'),
});

export const editChatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(
      CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH,
      `Message cannot exceed ${CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH} characters`
    ),
});

export const reactionBodySchema = z.object({
  reactionType: z.enum(CHAT_REACTION_TYPES),
});

export const reportMessageSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  description: z.string().trim().max(300).optional().default(''),
});

export const pollVoteSchema = z.object({
  selectedOption: z.string().trim().min(1).max(60),
});

export const createChatRoomSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .min(2)
    .max(80),
  type: z.enum(CHAT_ROOM_TYPES),
  match: objectIdString.nullable().optional().default(null),
  tournament: objectIdString.nullable().optional().default(null),
  description: z.string().trim().max(300).optional().default(''),
  isReadOnly: z.boolean().optional().default(false),
});

export const createChatPollSchema = z.object({
  roomId: objectIdString,
  matchId: objectIdString.nullable().optional().default(null),
  tournamentId: objectIdString.nullable().optional().default(null),
  question: z.string().trim().min(5).max(200),
  options: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40).optional(),
        label: z.string().trim().min(1).max(100),
      })
    )
    .min(2)
    .max(6),
  durationMinutes: z.coerce.number().int().min(1).max(10080).optional().default(60),
  allowVoteChange: z.boolean().optional().default(true),
});

export const moderationReasonSchema = z.object({
  reason: z.string().trim().min(3).max(300).default('Moderator review action'),
  reportId: objectIdString.optional(),
});

export const muteUserSchema = z.object({
  durationMinutes: z.coerce.number().int().min(1).max(43200).default(30),
  reason: z.string().trim().min(3).max(300).default('Muted by moderator'),
});

export const suspendUserSchema = z.object({
  reason: z.string().trim().min(3).max(300).default('Suspended by moderator'),
});
