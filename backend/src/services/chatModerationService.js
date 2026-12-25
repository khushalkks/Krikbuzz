import { z } from 'zod';
import { env } from '../config/env.js';
import {
  CHAT_SPAM_CONFIG,
  MODERATION_CATEGORIES,
  MODERATION_DECISIONS,
} from '../constants/appConstants.js';

export const moderationResultSchema = z.object({
  category: z.enum(MODERATION_CATEGORIES),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  confidence: z.number().min(0).max(1),
  decision: z.enum(MODERATION_DECISIONS),
  reason: z.string().trim().min(1).max(300),
});

const PII_PATTERNS = [
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i, // email address
  /\b(?:\d[ -]*?){13,19}\b/, // card-length digits
  /\b(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/, // phone number
];

const PHISHING_LINK_PATTERNS = [
  /https?:\/\/[^\s]*(?:bit\.ly|tinyurl\.com|free-?prize|claim-?bonus|crypto-?giveaway|phish)/i,
];

const SEVERE_THREAT_OR_HATE_PATTERNS = [
  /\b(?:i\s+will\s+kill|kill\s+yourself|murder\s+you|bomb\s+the\s+stadium)\b/i,
  /\b(?:racial\s+slur|hate\s+slur|die\s+scum)\b/i,
  /\b(?:fuck(?:ing|er|ed)?|shit(?:ty)?|bitch(?:es)?|asshole|bastard|motherfucker|cunt|whore|slut|retard)\b/i,
];

const BORDERLINE_ABUSE_PATTERNS = [
  /\b(?:idiot|moron|stupid\s+fan|shut\s+up\s+forever)\b/i,
];

/**
 * Normalizes user text safely without rendering HTML.
 */
export function sanitizePlainText(input) {
  return String(input || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

export function extractMentions(content) {
  const matches = String(content || '').match(/@([a-zA-Z0-9_]{2,30})/g) || [];
  return Array.from(
    new Set(matches.map((m) => m.slice(1).toLowerCase()))
  );
}

/**
 * Layer 1: Deterministic policy checks.
 * Preserves competitive cricket banter ("trash bowling", "useless shot", "crush them") as SAFE.
 */
export function evaluateDeterministicModeration(rawContent) {
  const content = sanitizePlainText(rawContent);

  if (!content) {
    return {
      category: 'SPAM',
      severity: 'LOW',
      confidence: 1,
      decision: 'BLOCK',
      reason: 'Message content cannot be empty.',
      source: 'DETERMINISTIC',
    };
  }

  if (content.length > CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH) {
    return {
      category: 'SPAM',
      severity: 'MEDIUM',
      confidence: 1,
      decision: 'BLOCK',
      reason: `Message exceeds maximum length of ${CHAT_SPAM_CONFIG.MAX_MESSAGE_LENGTH} characters.`,
      source: 'DETERMINISTIC',
    };
  }

  const mentions = extractMentions(content);
  if (mentions.length > CHAT_SPAM_CONFIG.MAX_MENTIONS_PER_MESSAGE) {
    return {
      category: 'SPAM',
      severity: 'MEDIUM',
      confidence: 0.99,
      decision: 'BLOCK',
      reason: `Maximum ${CHAT_SPAM_CONFIG.MAX_MENTIONS_PER_MESSAGE} user mentions allowed per message.`,
      source: 'DETERMINISTIC',
    };
  }

  // Repeated character flood (e.g. "ggggggggggggggg")
  if (/(.)\1{14,}/.test(content)) {
    return {
      category: 'SPAM',
      severity: 'MEDIUM',
      confidence: 0.96,
      decision: 'BLOCK',
      reason: 'Excessive repeated characters detected.',
      source: 'DETERMINISTIC',
    };
  }

  // Phishing or suspicious link flooding
  const urlMatches = content.match(/https?:\/\/\S+/gi) || [];
  if (
    urlMatches.length >= 2 ||
    PHISHING_LINK_PATTERNS.some((re) => re.test(content))
  ) {
    return {
      category: 'SCAM_OR_PHISHING',
      severity: 'HIGH',
      confidence: 0.97,
      decision: 'BLOCK',
      reason: 'Suspicious or excessive external links are not permitted in Fan Zone chat.',
      source: 'DETERMINISTIC',
    };
  }

  // PII leakage
  if (PII_PATTERNS.some((re) => re.test(content))) {
    return {
      category: 'PERSONAL_INFORMATION',
      severity: 'HIGH',
      confidence: 0.95,
      decision: 'BLOCK',
      reason: 'Sharing personal contact or financial numbers is blocked for user safety.',
      source: 'DETERMINISTIC',
    };
  }

  // Severe threats or hate speech
  if (SEVERE_THREAT_OR_HATE_PATTERNS.some((re) => re.test(content))) {
    return {
      category: 'THREATS',
      severity: 'HIGH',
      confidence: 0.98,
      decision: 'BLOCK',
      reason: 'Severe threat or hate speech policy violation.',
      source: 'DETERMINISTIC',
    };
  }

  // Borderline insult -> FLAG for moderator queue instead of harsh auto-block
  if (BORDERLINE_ABUSE_PATTERNS.some((re) => re.test(content))) {
    return {
      category: 'HARASSMENT',
      severity: 'MEDIUM',
      confidence: 0.78,
      decision: 'FLAG',
      reason: 'Borderline harassment language flagged for moderator review.',
      source: 'DETERMINISTIC',
    };
  }

  return {
    category: 'SAFE',
    severity: 'LOW',
    confidence: 0.98,
    decision: 'ALLOW',
    reason: 'No policy violation detected.',
    source: 'DETERMINISTIC',
  };
}

/**
 * Layer 2: Optional server-side Gemini classification with strict Zod parsing & timeout fallback.
 */
export async function evaluateWithAiProvider(
  content,
  { apiKey = env.geminiApiKey, fetcher = globalThis.fetch } = {}
) {
  if (!apiKey || typeof fetcher !== 'function') {
    return null;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel || 'gemini-3.5-flash-lite')}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt =
    'Classify this cricket fan chat message strictly as JSON with keys: ' +
    'category (HATE_SPEECH|HARASSMENT|THREATS|SEXUAL_CONTENT|SPAM|PERSONAL_INFORMATION|ABUSIVE_LANGUAGE|SCAM_OR_PHISHING|SAFE), ' +
    'severity (LOW|MEDIUM|HIGH), confidence (0..1), decision (ALLOW|FLAG|BLOCK|REVIEW), reason (short string). ' +
    'Allow normal cricket rivalry, team criticism, and banter as SAFE/ALLOW. ' +
    `Message: ${JSON.stringify(content)}`;

  const res = await fetcher(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(1800),
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini moderation HTTP ${res.status}`);
  }

  const payload = await res.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsedJson = JSON.parse(rawText);
  const validated = moderationResultSchema.parse(parsedJson);

  return {
    ...validated,
    source: 'GEMINI_AI',
  };
}

/**
 * Authoritative server-side layered moderation pipeline.
 */
export async function moderateChatMessage(
  content,
  { aiEvaluator = evaluateWithAiProvider, skipAiInTest = true } = {}
) {
  const layer1 = evaluateDeterministicModeration(content);
  if (layer1.decision === 'BLOCK') {
    return layer1;
  }

  if (skipAiInTest && env.nodeEnv === 'test' && aiEvaluator === evaluateWithAiProvider) {
    return layer1;
  }

  try {
    const aiDecision = await aiEvaluator(content);
    if (!aiDecision) {
      return layer1;
    }

    // Never allow AI to downgrade a Layer 1 deterministic FLAG to unreviewed ALLOW
    if (layer1.decision === 'FLAG' && aiDecision.decision === 'ALLOW') {
      return layer1;
    }

    return aiDecision;
  } catch {
    // Graceful fallback: deterministic safety continues even if AI provider fails or times out
    return {
      ...layer1,
      source: 'DETERMINISTIC_FALLBACK',
    };
  }
}
