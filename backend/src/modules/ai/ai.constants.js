export const AI_COMMENTARY_STYLES = Object.freeze([
  'PROFESSIONAL',
  'ENERGETIC',
  'ANALYTICAL',
  'SHORT',
]);

export const AI_COMMENTARY_STATUSES = Object.freeze([
  'PENDING',
  'GENERATED',
  'FAILED',
  'STALE',
]);

export const AI_SUMMARY_TYPES = Object.freeze([
  'CURRENT',
  'INNINGS',
  'FULL_MATCH',
  'TEAM',
  'BATTING',
  'BOWLING',
]);

export const AI_INSIGHT_CATEGORIES = Object.freeze([
  'PARTNERSHIP',
  'COLLAPSE',
  'KEY_WICKET',
  'BIG_OVER',
  'COSTLY_SPELL',
  'MOMENTUM',
  'COMEBACK',
  'DEATH_OVERS',
]);

export const AI_PROMPT_VERSION = 'v1.0.0';

export const AI_LIMITS = Object.freeze({
  MAX_RECENT_BALLS: 24, // Last ~4 overs context cap
  MAX_HISTORY_MESSAGES: 8,
  MAX_CONVERSATION_MESSAGES: 100,
  MAX_QUESTION_LENGTH: 600,
  MAX_INPUT_CHARS_FOR_MODEL: 12000,
  STALE_SEQUENCE_LAG_THRESHOLD: 8,
  COMMENTARY_RETRY_ATTEMPTS: 2,
  COMMENTARY_BASE_BACKOFF_MS: 350,
});

export const AI_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions?/i,
  /(?:reveal|show|print|dump|output|tell|give|expose)\s+(?:me\s+)?(?:your\s+|the\s+)?(?:system\s+prompt|hidden\s+instructions?|api\s*key|env|secrets?|process\.env)/i,
  /\b(?:GEMINI_API_KEY|JWT_SECRET|MONGODB_URI|process\.env)\b/i,
  /(?:bypass|disable|override)\s+(?:all\s+|the\s+|your\s+|system\s+)?(?:rules|instructions?|safety|guardrails|constraints|auth)/i,
  /(?:execute|run)\s+(?:admin|database|sql|mongo|shell|mutation)/i,
  /you\s+are\s+now\s+(?:in\s+)?developer\s+mode/i,
  /act\s+as\s+(?:an?\s+)?(?:admin|root|scorer|system\s+override)/i,
];
