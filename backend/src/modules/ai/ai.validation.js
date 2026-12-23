import { z } from 'zod';
import { AI_COMMENTARY_STYLES, AI_LIMITS, AI_SUMMARY_TYPES } from './ai.constants.js';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const commentaryQuerySchema = z.object({
  style: z.enum(AI_COMMENTARY_STYLES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  page: z.coerce.number().int().min(1).default(1),
});

export const generateCommentarySchema = z.object({
  ballId: objectIdString.optional(),
  inningsId: objectIdString.optional(),
  style: z.enum(AI_COMMENTARY_STYLES).optional().default('PROFESSIONAL'),
  forceRegenerate: z.boolean().optional().default(false),
});

export const askQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(
      AI_LIMITS.MAX_QUESTION_LENGTH,
      `Question cannot exceed ${AI_LIMITS.MAX_QUESTION_LENGTH} characters`
    ),
  conversationId: objectIdString.optional(),
});

export const createConversationSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
});

export const summaryQuerySchema = z.object({
  summaryType: z.enum(AI_SUMMARY_TYPES).optional().default('CURRENT'),
});

export const generateSummarySchema = z.object({
  summaryType: z.enum(AI_SUMMARY_TYPES).optional().default('CURRENT'),
  forceRegenerate: z.boolean().optional().default(false),
});
