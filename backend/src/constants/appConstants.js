export const DB_STATES = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

export const USER_ROLES = Object.freeze({
  USER: 'USER',
  SCORER: 'SCORER',
  MODERATOR: 'MODERATOR',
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

export const OUTBOX_STATUSES = Object.freeze(['PENDING', 'PUBLISHED']);

export const WS_EVENT_VERSION = 1;

export const WS_SERVER_EVENT_TYPES = Object.freeze({
  MATCH_SNAPSHOT: 'MATCH_SNAPSHOT',
  SUBSCRIBED: 'SUBSCRIBED',
  UNSUBSCRIBED: 'UNSUBSCRIBED',
  BALL_RECORDED: 'BALL_RECORDED',
  BALL_CORRECTED: 'BALL_CORRECTED',
  BALL_UNDONE: 'BALL_UNDONE',
  SCORE_UPDATED: 'SCORE_UPDATED',
  INNINGS_STARTED: 'INNINGS_STARTED',
  INNINGS_COMPLETED: 'INNINGS_COMPLETED',
  MATCH_STATUS_CHANGED: 'MATCH_STATUS_CHANGED',
  REPLAY_STARTED: 'REPLAY_STARTED',
  REPLAY_COMPLETED: 'REPLAY_COMPLETED',
  PREDICTION_ROUND_CREATED: 'PREDICTION_ROUND_CREATED',
  PREDICTION_ROUND_UPDATED: 'PREDICTION_ROUND_UPDATED',
  PREDICTION_ROUND_LOCKED: 'PREDICTION_ROUND_LOCKED',
  PREDICTION_SUBMITTED: 'PREDICTION_SUBMITTED',
  PREDICTION_SETTLED: 'PREDICTION_SETTLED',
  PREDICTION_CANCELLED: 'PREDICTION_CANCELLED',
  PREDICTION_STATS_UPDATED: 'PREDICTION_STATS_UPDATED',
  LEADERBOARD_UPDATED: 'LEADERBOARD_UPDATED',
  USER_RANK_CHANGED: 'USER_RANK_CHANGED',
  ACHIEVEMENT_UNLOCKED: 'ACHIEVEMENT_UNLOCKED',
  TOURNAMENT_LEADERBOARD_UPDATED: 'TOURNAMENT_LEADERBOARD_UPDATED',
  CHAT_MESSAGE_CREATED: 'CHAT_MESSAGE_CREATED',
  CHAT_MESSAGE_UPDATED: 'CHAT_MESSAGE_UPDATED',
  CHAT_MESSAGE_DELETED: 'CHAT_MESSAGE_DELETED',
  CHAT_MESSAGE_FLAGGED: 'CHAT_MESSAGE_FLAGGED',
  CHAT_REACTION_UPDATED: 'CHAT_REACTION_UPDATED',
  CHAT_TYPING_UPDATED: 'CHAT_TYPING_UPDATED',
  CHAT_USER_JOINED: 'CHAT_USER_JOINED',
  CHAT_USER_LEFT: 'CHAT_USER_LEFT',
  CHAT_ROOM_UPDATED: 'CHAT_ROOM_UPDATED',
  CHAT_ANNOUNCEMENT_CREATED: 'CHAT_ANNOUNCEMENT_CREATED',
  CHAT_POLL_CREATED: 'CHAT_POLL_CREATED',
  CHAT_POLL_UPDATED: 'CHAT_POLL_UPDATED',
  CHAT_POLL_VOTE_UPDATED: 'CHAT_POLL_VOTE_UPDATED',
  CHAT_POLL_CLOSED: 'CHAT_POLL_CLOSED',
  CHAT_MODERATION_ACTION: 'CHAT_MODERATION_ACTION',
  AI_COMMENTARY_CREATED: 'AI_COMMENTARY_CREATED',
  AI_COMMENTARY_UPDATED: 'AI_COMMENTARY_UPDATED',
  AI_COMMENTARY_FAILED: 'AI_COMMENTARY_FAILED',
  ERROR: 'ERROR',
  PING: 'PING',
  PONG: 'PONG',
});

export const WS_CLIENT_MESSAGE_TYPES = Object.freeze([
  'SUBSCRIBE_MATCH',
  'UNSUBSCRIBE_MATCH',
  'PING',
  'JOIN_ROOM',
  'LEAVE_ROOM',
  'SEND_MESSAGE',
  'EDIT_MESSAGE',
  'DELETE_MESSAGE',
  'ADD_REACTION',
  'REMOVE_REACTION',
  'TYPING_START',
  'TYPING_STOP',
  'SEND_POLL_VOTE',
]);

export const WS_LIMITS = Object.freeze({
  MAX_PAYLOAD_BYTES: 16 * 1024,
  MAX_CONNECTIONS: 1000,
  TICKET_TTL_SECONDS: 60,
  HEARTBEAT_INTERVAL_MS: 25000,
  REPLAY_BATCH_SIZE: 50,
  MAX_OUTBOX_RETRIES: 10,
});

export const PREDICTION_BUCKETS = Object.freeze(['0_5', '6_10', '11_PLUS']);

export const PREDICTION_ROUND_STATUSES = Object.freeze([
  'OPEN',
  'LOCKED',
  'SETTLED',
  'CANCELLED',
]);

export const PREDICTION_ENTRY_STATUSES = Object.freeze([
  'ACTIVE',
  'WON',
  'LOST',
  'VOID',
]);

export const PREDICTION_SCORING_CONFIG = Object.freeze({
  WIN_POINTS: 10,
  ADJACENT_POINTS: 3,
  LOSS_POINTS: 0,
  VOID_POINTS: 0,
  DEFAULT_WINDOW_SECONDS: 45,
});

export const SIMULATOR_CONFIG = Object.freeze({
  INTERVAL_MS: 2500,
});

export const FORMAT_MAX_OVERS = Object.freeze({
  T20: 20,
  ODI: 50,
  TEST: null,
});

export const PREDICTION_RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 60 * 1000,
  MAX_REQUESTS: 30,
});

export const TOURNAMENT_STATUSES = Object.freeze([
  'UPCOMING',
  'LIVE',
  'COMPLETED',
]);

export const ACHIEVEMENT_RARITIES = Object.freeze([
  'COMMON',
  'RARE',
  'EPIC',
  'LEGENDARY',
]);

export const LEADERBOARD_CONFIG = Object.freeze({
  DEFAULT_LIMIT: 100,
  MAX_LIMIT: 100,
  CACHE_TTL_MS: 15000,
});

export const INITIAL_ACHIEVEMENTS = Object.freeze([
  {
    code: 'FIRST_PREDICTION',
    title: 'First Prediction',
    description: 'Complete your first settled prediction.',
    category: 'MILESTONE',
    icon: 'Target',
    rarity: 'COMMON',
    conditionConfig: { metric: 'settledPredictions', threshold: 1 },
  },
  {
    code: 'FIRST_WIN',
    title: 'First Win',
    description: 'Win your first next-over prediction.',
    category: 'MILESTONE',
    icon: 'CheckCircle2',
    rarity: 'COMMON',
    conditionConfig: { metric: 'correctPredictions', threshold: 1 },
  },
  {
    code: 'PREDICTION_MASTER',
    title: 'Prediction Master',
    description: 'Achieve 50 correct over predictions.',
    category: 'MASTERY',
    icon: 'Award',
    rarity: 'EPIC',
    conditionConfig: { metric: 'correctPredictions', threshold: 50 },
  },
  {
    code: 'ACCURACY_EXPERT',
    title: 'Accuracy Expert',
    description: 'Maintain 80%+ accuracy across at least 20 settled predictions.',
    category: 'PRECISION',
    icon: 'Crosshair',
    rarity: 'EPIC',
    conditionConfig: {
      metric: 'accuracyPercentage',
      threshold: 80,
      minSettled: 20,
    },
  },
  {
    code: 'HOT_STREAK',
    title: 'Hot Streak',
    description: 'Win 5 consecutive predictions in a row.',
    category: 'STREAK',
    icon: 'Flame',
    rarity: 'RARE',
    conditionConfig: { metric: 'longestPredictionStreak', threshold: 5 },
  },
  {
    code: 'UNSTOPPABLE',
    title: 'Unstoppable',
    description: 'Win 10 consecutive predictions in a row.',
    category: 'STREAK',
    icon: 'Zap',
    rarity: 'LEGENDARY',
    conditionConfig: { metric: 'longestPredictionStreak', threshold: 10 },
  },
  {
    code: 'CENTURY_PREDICTOR',
    title: 'Century Predictor',
    description: 'Reach 100 settled predictions.',
    category: 'MILESTONE',
    icon: 'Trophy',
    rarity: 'RARE',
    conditionConfig: { metric: 'settledPredictions', threshold: 100 },
  },
  {
    code: 'TOP_10_PLAYER',
    title: 'Top 10 Player',
    description: 'Break into the Global Leaderboard top 10.',
    category: 'RANK',
    icon: 'Medal',
    rarity: 'EPIC',
    conditionConfig: { metric: 'globalRank', threshold: 10 },
  },
  {
    code: 'PODIUM_FINISHER',
    title: 'Podium Finisher',
    description: 'Reach the Global Leaderboard top 3 podium.',
    category: 'RANK',
    icon: 'Crown',
    rarity: 'LEGENDARY',
    conditionConfig: { metric: 'globalRank', threshold: 3 },
  },
  {
    code: 'TOURNAMENT_CHAMPION',
    title: 'Tournament Champion',
    description: 'Finish #1 in a completed tournament leaderboard.',
    category: 'TOURNAMENT',
    icon: 'Crown',
    rarity: 'LEGENDARY',
    conditionConfig: { metric: 'tournamentRank', threshold: 1 },
  },
]);

export const RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_REQUESTS: 100,
});

export const AUTH_RATE_LIMIT_CONFIG = Object.freeze({
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_ATTEMPTS: 20,
});

export const CHAT_ROOM_TYPES = Object.freeze([
  'MATCH_ROOM',
  'GENERAL_FAN_ZONE',
  'TOURNAMENT_ROOM',
]);

export const CHAT_MESSAGE_TYPES = Object.freeze([
  'TEXT',
  'SYSTEM',
  'ANNOUNCEMENT',
]);

export const CHAT_MESSAGE_STATUSES = Object.freeze([
  'ACTIVE',
  'FLAGGED',
  'HIDDEN',
  'DELETED',
]);

export const MODERATION_CATEGORIES = Object.freeze([
  'HATE_SPEECH',
  'HARASSMENT',
  'THREATS',
  'SEXUAL_CONTENT',
  'SPAM',
  'PERSONAL_INFORMATION',
  'ABUSIVE_LANGUAGE',
  'SCAM_OR_PHISHING',
  'SAFE',
]);

export const MODERATION_DECISIONS = Object.freeze([
  'ALLOW',
  'FLAG',
  'BLOCK',
  'REVIEW',
]);

export const CHAT_REACTION_TYPES = Object.freeze([
  'LIKE',
  'LOVE',
  'LAUGH',
  'FIRE',
  'SAD',
  'WOW',
]);

export const REPORT_REASONS = Object.freeze([
  'SPAM',
  'HATE_SPEECH',
  'HARASSMENT',
  'THREATS',
  'SCAM_OR_PHISHING',
  'PERSONAL_INFORMATION',
  'OFF_TOPIC',
  'OTHER',
]);

export const REPORT_STATUSES = Object.freeze([
  'PENDING',
  'REVIEWED',
  'DISMISSED',
  'ACTIONED',
]);

export const POLL_STATUSES = Object.freeze([
  'SCHEDULED',
  'ACTIVE',
  'CLOSED',
  'CANCELLED',
]);

export const USER_CHAT_STATUSES = Object.freeze([
  'ACTIVE',
  'MUTED',
  'SUSPENDED',
]);

export const CHAT_SPAM_CONFIG = Object.freeze({
  MAX_MESSAGES_PER_10S: 5,
  MAX_MESSAGES_PER_MINUTE: 30,
  MAX_MESSAGE_LENGTH: 500,
  MAX_MENTIONS_PER_MESSAGE: 5,
  IDENTICAL_COOLDOWN_MS: 15000,
  EDIT_WINDOW_MINUTES: 15,
  TYPING_THROTTLE_MS: 2000,
});
