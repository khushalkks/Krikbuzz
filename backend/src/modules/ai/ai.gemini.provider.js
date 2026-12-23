import { env } from '../../config/env.js';
import { getGeminiClient } from '../../config/gemini.js';
import { AI_LIMITS } from './ai.constants.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableProviderError(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').toLowerCase();
  if (status === 429 || status === 503 || status === 502 || status === 504) {
    return true;
  }
  return (
    msg.includes('rate limit') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('network')
  );
}

/**
 * Isolated Google Gemini SDK provider adapter with timeouts, token bounds, and bounded retries.
 * Keeps provider SDK specifics decoupled from domain services.
 */
export function createGeminiProvider({
  clientFactory = getGeminiClient,
  model = env.geminiModel,
  timeoutMs = env.aiRequestTimeoutMs,
  maxOutputTokens = env.aiMaxOutputTokens,
  maxRetries = AI_LIMITS.COMMENTARY_RETRY_ATTEMPTS,
} = {}) {
  let providerErrorsCount = 0;
  let lastErrorSummary = null;

  async function generateText({
    systemInstruction,
    contents,
    temperature = 0.3,
    responseMimeType = undefined,
    maxTokens = maxOutputTokens,
  }) {
    if (!env.aiEnabled) {
      throw new Error('AI features are disabled by server configuration');
    }

    const client = clientFactory();
    if (!client) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const trimmedContents =
      typeof contents === 'string'
        ? contents.slice(0, AI_LIMITS.MAX_INPUT_CHARS_FOR_MODEL)
        : contents;

    let lastErr = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await client.models.generateContent({
          model,
          contents: trimmedContents,
          config: {
            ...(systemInstruction ? { systemInstruction } : {}),
            temperature,
            maxOutputTokens: Math.min(maxTokens, maxOutputTokens),
            ...(responseMimeType ? { responseMimeType } : {}),
            abortSignal: controller.signal,
          },
        });

        clearTimeout(timer);

        const text =
          typeof response?.text === 'string'
            ? response.text.trim()
            : response?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
              '';

        if (!text) {
          throw new Error('Gemini returned an empty response');
        }

        return {
          text,
          provider: 'google-gemini',
          model,
        };
      } catch (err) {
        clearTimeout(timer);
        lastErr =
          err?.name === 'AbortError'
            ? new Error(`Gemini request timed out after ${timeoutMs}ms`)
            : err;

        providerErrorsCount += 1;
        lastErrorSummary = {
          at: new Date().toISOString(),
          message: String(lastErr?.message || 'Provider error').slice(0, 180),
        };

        if (attempt < maxRetries && isRetryableProviderError(lastErr)) {
          const delayMs =
            AI_LIMITS.COMMENTARY_BASE_BACKOFF_MS * Math.pow(2, attempt) +
            Math.floor(Math.random() * 120);
          await sleep(delayMs);
          continue;
        }
        break;
      }
    }

    throw lastErr;
  }

  async function generateJson(opts) {
    const res = await generateText({
      ...opts,
      responseMimeType: 'application/json',
      temperature: opts.temperature ?? 0.2,
    });
    try {
      return {
        data: JSON.parse(res.text),
        provider: res.provider,
        model: res.model,
      };
    } catch {
      throw new Error('Gemini returned malformed JSON');
    }
  }

  function getStats() {
    return {
      model,
      configured: Boolean(clientFactory()),
      providerErrorsCount,
      lastErrorSummary,
    };
  }

  return {
    generateText,
    generateJson,
    getStats,
  };
}

export const geminiProvider = createGeminiProvider();
