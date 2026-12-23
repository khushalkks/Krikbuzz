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

export const RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_REQUESTS: 100,
});

export const AUTH_RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_ATTEMPTS: 20,
});
