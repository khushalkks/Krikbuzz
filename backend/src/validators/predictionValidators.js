import { z } from 'zod';
import { PREDICTION_BUCKETS } from '../constants/appConstants.js';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid MongoDB ObjectId');

export const submitPredictionSchema = z.object({
  selectedBucket: z.enum(PREDICTION_BUCKETS, {
    errorMap: () => ({
      message: 'selectedBucket must be one of 0_5, 6_10, or 11_PLUS',
    }),
  }),
});

export const createPredictionRoundSchema = z.object({
  matchId: objectIdString,
  inningsId: objectIdString.optional(),
  overNumber: z.number().int().min(1),
  windowSeconds: z.number().int().min(5).max(600).optional(),
  question: z.string().trim().min(5).max(200).optional(),
});

export const cancelPredictionRoundSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Cancellation reason must be at least 3 characters')
    .max(300)
    .default('Round cancelled by administrator'),
});

export const historyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
