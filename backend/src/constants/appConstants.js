export const DB_STATES = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

export const USER_ROLES = Object.freeze({
  USER: 'USER',
  SCORER: 'SCORER',
  ADMIN: 'ADMIN',
});

export const PLAYER_ROLES = Object.freeze([
  'BATTER',
  'BOWLER',
  'ALL_ROUNDER',
  'WICKET_KEEPER',
]);

export const MATCH_FORMATS = Object.freeze(['T20', 'ODI', 'TEST']);

export const MATCH_STATUSES = Object.freeze([
  'UPCOMING',
  'LIVE',
  'COMPLETED',
  'ABANDONED',
]);

export const ALLOWED_MATCH_TRANSITIONS = Object.freeze({
  UPCOMING: ['UPCOMING', 'LIVE', 'ABANDONED'],
  LIVE: ['LIVE', 'COMPLETED', 'ABANDONED'],
  COMPLETED: ['COMPLETED'],
  ABANDONED: ['ABANDONED'],
});

export const TOSS_DECISIONS = Object.freeze(['BAT', 'BOWL']);

export const INNINGS_STATUSES = Object.freeze([
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
  'DECLARED',
]);

export const EXTRA_TYPES = Object.freeze([
  'NONE',
  'WIDE',
  'NO_BALL',
  'BYE',
  'LEG_BYE',
  'PENALTY',
]);

export const LEGAL_EXTRA_TYPES = Object.freeze(['NONE', 'BYE', 'LEG_BYE']);

export const WICKET_TYPES = Object.freeze([
  'BOWLED',
  'CAUGHT',
  'LBW',
  'RUN_OUT',
  'STUMPED',
  'HIT_WICKET',
  'RETIRED_HURT',
  'RETIRED_OUT',
]);

export const BOWLER_CREDITED_WICKETS = Object.freeze([
  'BOWLED',
  'CAUGHT',
  'LBW',
  'STUMPED',
  'HIT_WICKET',
]);

export const SCORING_AUDIT_ACTIONS = Object.freeze([
  'BALL_RECORDED',
  'BALL_UNDONE',
  'BALL_CORRECTED',
]);

export const RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_REQUESTS: 100,
});

export const AUTH_RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_ATTEMPTS: 20,
});
