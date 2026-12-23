import { z } from 'zod';
import { EXTRA_TYPES, WICKET_TYPES } from '../constants/appConstants.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid MongoDB ObjectId');

export const submitBallSchema = z.object({
  striker: objectIdSchema,
  nonStriker: objectIdSchema,
  bowler: objectIdSchema,
  batterRuns: z
    .number()
    .int()
    .refine((v) => [0, 1, 2, 3, 4, 6].includes(v), {
      message: 'batterRuns must be 0, 1, 2, 3, 4, or 6',
    })
    .default(0),
  extras: z.number().int().min(0).optional(),
  extraType: z.enum(EXTRA_TYPES).default('NONE'),
  isWicket: z.boolean().default(false),
  wicketType: z.enum(WICKET_TYPES).nullable().optional(),
  dismissedPlayer: objectIdSchema.nullable().optional(),
  fielder: objectIdSchema.nullable().optional(),
  commentary: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

export const undoBallSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Undo reason must be at least 3 characters')
    .max(300)
    .default('Scorer undo last delivery'),
});

export const ballListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  includeUndone: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  order: z.enum(['asc', 'desc']).default('desc'),
});
