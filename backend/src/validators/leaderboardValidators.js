import { z } from 'zod';
import {
  ACHIEVEMENT_RARITIES,
  LEADERBOARD_CONFIG,
  TOURNAMENT_STATUSES,
} from '../constants/appConstants.js';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const leaderboardQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEADERBOARD_CONFIG.MAX_LIMIT)
    .default(LEADERBOARD_CONFIG.DEFAULT_LIMIT),
  weekOffset: z.coerce.number().int().min(0).max(52).default(0),
  monthOffset: z.coerce.number().int().min(0).max(24).default(0),
});

export const createTournamentSchema = z
  .object({
    name: z.string().trim().min(3).max(140),
    shortName: z.string().trim().toUpperCase().min(2).max(24),
    description: z.string().trim().max(500).optional().default(''),
    season: z.string().trim().max(40).optional().default(''),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    status: z.enum(TOURNAMENT_STATUSES).optional().default('UPCOMING'),
    teams: z.array(objectIdString).optional().default([]),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: 'endDate cannot be earlier than startDate',
    path: ['endDate'],
  });

export const updateTournamentSchema = z
  .object({
    name: z.string().trim().min(3).max(140).optional(),
    shortName: z.string().trim().toUpperCase().min(2).max(24).optional(),
    description: z.string().trim().max(500).optional(),
    season: z.string().trim().max(40).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    status: z.enum(TOURNAMENT_STATUSES).optional(),
    teams: z.array(objectIdString).optional(),
  })
  .refine(
    (d) => Object.keys(d).length > 0,
    'At least one field must be provided to update tournament'
  );

export const createAchievementSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(60),
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(3).max(300),
  category: z.string().trim().toUpperCase().min(2).max(40).default('GENERAL'),
  icon: z.string().trim().max(40).default('Award'),
  rarity: z.enum(ACHIEVEMENT_RARITIES).default('COMMON'),
  conditionConfig: z.record(z.any()).default({}),
  isActive: z.boolean().optional().default(true),
});

export const updateAchievementSchema = createAchievementSchema
  .partial()
  .refine(
    (d) => Object.keys(d).length > 0,
    'At least one field must be provided to update achievement'
  );
