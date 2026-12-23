import { GoogleGenAI } from '@google/genai';
import { env } from './env.js';

let cachedClient = null;
let cachedApiKey = null;

/**
 * Returns a configured GoogleGenAI SDK client on the backend only.
 * Returns null cleanly when AI is disabled or GEMINI_API_KEY is unset.
 */
export function getGeminiClient({
  apiKey = env.geminiApiKey,
  aiEnabled = env.aiEnabled,
} = {}) {
  const key = String(apiKey || '').trim();
  if (!aiEnabled || !key) {
    return null;
  }

  if (cachedClient && cachedApiKey === key) {
    return cachedClient;
  }

  cachedClient = new GoogleGenAI({ apiKey: key });
  cachedApiKey = key;
  return cachedClient;
}

export function getGeminiConfigSummary() {
  return {
    provider: 'google-gemini',
    sdk: '@google/genai',
    model: env.geminiModel,
    aiEnabled: env.aiEnabled,
    commentaryEnabled: env.aiEnabled && env.aiCommentaryEnabled,
    analysisEnabled: env.aiEnabled && env.aiAnalysisEnabled,
    configured: Boolean(env.aiEnabled && env.geminiApiKey),
    timeoutMs: env.aiRequestTimeoutMs,
    maxOutputTokens: env.aiMaxOutputTokens,
    cacheTtlSeconds: env.aiCacheTtlSeconds,
    maxQuestionsPerMinute: env.aiMaxQuestionsPerMinute,
  };
}
