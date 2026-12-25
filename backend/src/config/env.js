import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config();
}

const booleanFlag = (defaultValue) =>
  z
    .preprocess((val) => {
      if (val === undefined || val === null || val === '') return defaultValue;
      if (typeof val === 'boolean') return val;
      const lower = String(val).trim().toLowerCase();
      if (['true', '1', 'yes', 'on'].includes(lower)) return true;
      if (['false', '0', 'no', 'off'].includes(lower)) return false;
      return val;
    }, z.boolean())
    .default(defaultValue);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  WS_PATH: z.string().default('/ws'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  AI_ENABLED: booleanFlag(true),
  AI_COMMENTARY_ENABLED: booleanFlag(true),
  AI_ANALYSIS_ENABLED: booleanFlag(true),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(50).max(4096).default(500),
  AI_CACHE_TTL_SECONDS: z.coerce.number().int().min(5).max(86400).default(300),
  AI_MAX_QUESTIONS_PER_MINUTE: z.coerce.number().int().min(1).max(120).default(10),
  SPORTMONKS_API_TOKEN: z.string().optional().default(''),
  SPORTMONKS_BASE_URL: z
    .string()
    .trim()
    .default('https://cricket.sportmonks.com/api/v2.0'),
  SPORTMONKS_SYNC_ENABLED: booleanFlag(false),
  SPORTMONKS_SYNC_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(10000)
    .max(3600000)
    .default(60000),
  REDIS_URL: z.string().optional().default(''),
});

export function loadEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return Object.freeze({
    port: parsed.data.PORT,
    nodeEnv: parsed.data.NODE_ENV,
    mongodbUri: parsed.data.MONGODB_URI.trim(),
    jwtSecret: parsed.data.JWT_SECRET.trim(),
    jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
    clientUrl: parsed.data.CLIENT_URL,
    wsPath: parsed.data.WS_PATH.startsWith('/')
      ? parsed.data.WS_PATH
      : `/${parsed.data.WS_PATH}`,
    geminiApiKey: parsed.data.GEMINI_API_KEY.trim(),
    geminiModel: parsed.data.GEMINI_MODEL.trim(),
    aiEnabled: parsed.data.AI_ENABLED,
    aiCommentaryEnabled: parsed.data.AI_COMMENTARY_ENABLED,
    aiAnalysisEnabled: parsed.data.AI_ANALYSIS_ENABLED,
    aiRequestTimeoutMs: parsed.data.AI_REQUEST_TIMEOUT_MS,
    aiMaxOutputTokens: parsed.data.AI_MAX_OUTPUT_TOKENS,
    aiCacheTtlSeconds: parsed.data.AI_CACHE_TTL_SECONDS,
    aiMaxQuestionsPerMinute: parsed.data.AI_MAX_QUESTIONS_PER_MINUTE,
    sportmonksApiToken: parsed.data.SPORTMONKS_API_TOKEN.trim(),
    sportmonksBaseUrl: parsed.data.SPORTMONKS_BASE_URL.replace(/\/$/, ''),
    sportmonksSyncEnabled: parsed.data.SPORTMONKS_SYNC_ENABLED,
    sportmonksSyncIntervalMs: parsed.data.SPORTMONKS_SYNC_INTERVAL_MS,
    redisUrl: parsed.data.REDIS_URL.trim(),
  });
}

export const env = loadEnv();
