import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().optional().default(''),
  WS_PATH: z.string().default('/ws'),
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
    geminiApiKey: parsed.data.GEMINI_API_KEY.trim(),
    wsPath: parsed.data.WS_PATH.startsWith('/')
      ? parsed.data.WS_PATH
      : `/${parsed.data.WS_PATH}`,
  });
}

export const env = loadEnv();
