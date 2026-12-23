import { z } from 'zod';
import {
  INNINGS_STATUSES,
  MATCH_FORMATS,
  MATCH_STATUSES,
  PLAYER_ROLES,
  TOSS_DECISIONS,
} from '../constants/appConstants.js';

const objectIdString = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Must be a valid 24-character ObjectId');

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(80),
  shortName: z.string().trim().toUpperCase().min(2).max(6),
  country: z.string().trim().min(2).max(60),
  logo: z.string().trim().max(300).optional().default(''),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Invalid hex color')
    .optional()
    .default('#0284C7'),
  homeGround: z.string().trim().max(120).optional().default(''),
});

export const updateTeamSchema = createTeamSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'At least one field must be provided to update team'
);

export const createPlayerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  shortName: z.string().trim().min(2).max(40),
  team: objectIdString,
  role: z.enum(PLAYER_ROLES),
  battingStyle: z.string().trim().max(60).optional().default(''),
  bowlingStyle: z.string().trim().max(60).optional().default(''),
  nationality: z.string().trim().min(2).max(60),
  image: z.string().trim().max(300).optional().default(''),
});

export const updatePlayerSchema = createPlayerSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'At least one field must be provided to update player'
);

export const createMatchSchema = z
  .object({
    title: z.string().trim().min(3).max(140),
    shortTitle: z.string().trim().min(3).max(60),
    format: z.enum(MATCH_FORMATS),
    teamA: objectIdString,
    teamB: objectIdString,
    venue: z.string().trim().min(2).max(120),
    city: z.string().trim().max(80).optional().default(''),
    country: z.string().trim().max(60).optional().default(''),
    startTime: z.coerce.date(),
    status: z.enum(MATCH_STATUSES).optional().default('UPCOMING'),
    tossWinner: objectIdString.nullable().optional().default(null),
    tossDecision: z.enum(TOSS_DECISIONS).nullable().optional().default(null),
    winner: objectIdString.nullable().optional().default(null),
    tournament: objectIdString.nullable().optional().default(null),
    resultDescription: z.string().trim().max(240).optional().default(''),
    currentInnings: z.coerce.number().int().min(0).max(4).optional().default(0),
    isDemo: z.boolean().optional().default(false),
  })
  .refine((data) => data.teamA !== data.teamB, {
    message: 'A team cannot play against itself',
    path: ['teamB'],
  });

export const updateMatchSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    shortTitle: z.string().trim().min(3).max(60).optional(),
    format: z.enum(MATCH_FORMATS).optional(),
    venue: z.string().trim().min(2).max(120).optional(),
    city: z.string().trim().max(80).optional(),
    country: z.string().trim().max(60).optional(),
    startTime: z.coerce.date().optional(),
    status: z.enum(MATCH_STATUSES).optional(),
    tossWinner: objectIdString.nullable().optional(),
    tossDecision: z.enum(TOSS_DECISIONS).nullable().optional(),
    winner: objectIdString.nullable().optional(),
    tournament: objectIdString.nullable().optional(),
    resultDescription: z.string().trim().max(240).optional(),
    currentInnings: z.coerce.number().int().min(0).max(4).optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field must be provided to update match'
  );

export const matchListQuerySchema = z.object({
  status: z.enum(MATCH_STATUSES).optional(),
  format: z.enum(MATCH_FORMATS).optional(),
  team: objectIdString.optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  sort: z
    .enum(['startTime', '-startTime', 'createdAt', '-createdAt'])
    .optional()
    .default('startTime'),
});

export const createInningsSchema = z
  .object({
    inningsNumber: z.coerce.number().int().min(1).max(4),
    battingTeam: objectIdString,
    bowlingTeam: objectIdString,
    totalRuns: z.coerce.number().int().min(0).optional().default(0),
    wickets: z.coerce.number().int().min(0).max(10).optional().default(0),
    legalBalls: z.coerce.number().int().min(0).optional().default(0),
    extras: z.coerce.number().int().min(0).optional().default(0),
    inningsStatus: z.enum(INNINGS_STATUSES).optional().default('NOT_STARTED'),
  })
  .refine((data) => data.battingTeam !== data.bowlingTeam, {
    message: 'battingTeam and bowlingTeam must be different',
    path: ['bowlingTeam'],
  });

export const updateInningsSchema = z
  .object({
    totalRuns: z.coerce.number().int().min(0).optional(),
    wickets: z.coerce.number().int().min(0).max(10).optional(),
    legalBalls: z.coerce.number().int().min(0).optional(),
    extras: z.coerce.number().int().min(0).optional(),
    inningsStatus: z.enum(INNINGS_STATUSES).optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field must be provided to update innings'
  );
