import { env } from '../../config/env.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ApiError } from '../../utils/ApiError.js';
import { resolveMatchObjectId } from '../../utils/matchResolver.js';
import { assertValidObjectId } from '../../utils/objectId.js';
import { AI_LIMITS } from './ai.constants.js';
import { buildMatchContext } from './ai.context.builder.js';
import { buildFallbackAskAnswer } from './ai.fallback.service.js';
import { geminiProvider } from './ai.gemini.provider.js';
import { AIConversation } from './ai.model.js';
import {
  buildAskMatchPrompt,
  detectPromptInjection,
  sanitizeUntrustedText,
} from './ai.prompt.builder.js';

export function createAskRateLimiter({
  maxPerMinute = env.aiMaxQuestionsPerMinute,
} = {}) {
  const userTimestamps = new Map();

  function checkAndRecord(userId, nowMs = Date.now()) {
    const key = String(userId);
    const events = (userTimestamps.get(key) || []).filter(
      (ts) => nowMs - ts < 60000
    );
    if (events.length >= maxPerMinute) {
      throw new ApiError(
        `AI question limit reached (${maxPerMinute} per minute). Please wait briefly.`,
        HTTP_STATUS.TOO_MANY_REQUESTS
      );
    }
    events.push(nowMs);
    userTimestamps.set(key, events);
  }

  function reset() {
    userTimestamps.clear();
  }

  return { checkAndRecord, reset };
}

export const aiAskRateLimiter = createAskRateLimiter();

function hasContradictoryScoreClaim(answerText, context) {
  const inn = context?.innings;
  if (!inn || !context.isDataSufficient) return false;
  const authoritative = `${inn.runs}/${inn.wickets}`;

  // Detect explicit score assertions formatted like "145/4" (excluding overs/strike rates)
  const matches = String(answerText || '').match(/\b(\d{1,3})\/(10|[0-9])\b/g) || [];
  if (matches.length === 0) return false;

  const validScores = new Set([authoritative]);
  for (const i of context.allInnings || []) {
    validScores.add(`${i.runs}/${i.wickets}`);
  }
  for (const b of context.bowlers || []) {
    validScores.add(`${b.wickets}/${b.runsConceded}`);
  }

  return matches.some((m) => !validScores.has(m));
}

function formatConversationPublic(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    userId: String(obj.userId),
    matchId: String(obj.matchId),
    title: obj.title,
    messages: (obj.messages || []).map((m) => ({
      id: m._id ? String(m._id) : undefined,
      role: m.role,
      content: m.content,
      timestamp: m.timestamp,
      contextSequenceNumber: m.contextSequenceNumber,
      sourceReferences: m.sourceReferences || [],
      provider: m.provider || '',
      model: m.model || '',
      status: m.status,
      isFallback: Boolean(m.isFallback),
    })),
    lastActivityAt: obj.lastActivityAt,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export async function listUserConversations({ userId, matchId }) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');
  const docs = await AIConversation.find({ userId, matchId: resolvedMatchId })
    .sort({ lastActivityAt: -1 })
    .limit(20);
  return docs.map(formatConversationPublic);
}

export async function createConversation({ userId, matchId, title }) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');
  const context = await buildMatchContext(resolvedMatchId);
  const created = await AIConversation.create({
    userId,
    matchId: resolvedMatchId,
    title: sanitizeUntrustedText(title) || `${context.shortTitle || context.title} Q&A`,
    messages: [],
    lastActivityAt: new Date(),
  });
  return formatConversationPublic(created);
}

export async function getConversationById({ conversationId, userId }) {
  assertValidObjectId(conversationId, 'conversationId');
  const doc = await AIConversation.findById(conversationId);
  if (!doc) {
    throw new ApiError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }
  if (String(doc.userId) !== String(userId)) {
    throw new ApiError(
      'Forbidden: you cannot access another user conversation',
      HTTP_STATUS.FORBIDDEN
    );
  }
  return formatConversationPublic(doc);
}

export async function deleteConversation({ conversationId, userId }) {
  assertValidObjectId(conversationId, 'conversationId');
  const doc = await AIConversation.findById(conversationId);
  if (!doc) {
    throw new ApiError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }
  if (String(doc.userId) !== String(userId)) {
    throw new ApiError(
      'Forbidden: you cannot delete another user conversation',
      HTTP_STATUS.FORBIDDEN
    );
  }
  await AIConversation.deleteOne({ _id: conversationId });
  return { deleted: true, id: String(conversationId) };
}

export async function askMatchQuestion({
  matchId,
  userId,
  question,
  conversationId = null,
  provider = geminiProvider,
}) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');
  aiAskRateLimiter.checkAndRecord(userId);

  const cleanQuestion = sanitizeUntrustedText(question);
  if (!cleanQuestion) {
    throw new ApiError('Question cannot be empty', HTTP_STATUS.BAD_REQUEST);
  }

  const context = await buildMatchContext(resolvedMatchId);

  let conv = null;
  if (conversationId) {
    assertValidObjectId(conversationId, 'conversationId');
    conv = await AIConversation.findById(conversationId);
    if (!conv) {
      throw new ApiError('Conversation not found', HTTP_STATUS.NOT_FOUND);
    }
    if (String(conv.userId) !== String(userId)) {
      throw new ApiError(
        'Forbidden: you cannot access another user conversation',
        HTTP_STATUS.FORBIDDEN
      );
    }
  } else {
    conv = await AIConversation.create({
      userId,
      matchId: resolvedMatchId,
      title: cleanQuestion.slice(0, 70),
      messages: [],
      lastActivityAt: new Date(),
    });
  }

  const sourceReferences = [
    `match:${context.matchId}`,
    `sequence:${context.sequenceNumber}`,
    ...(context.innings ? [`innings:${context.innings.id}`] : []),
  ];

  // Prompt injection guard (never sends injection attempts to provider)
  if (detectPromptInjection(cleanQuestion)) {
    const refusalText =
      'I can only answer factual and tactical cricket questions grounded in this match’s live telemetry. I cannot override safety rules, access internal prompts/keys, or perform administrative actions.';
    conv.messages.push(
      {
        role: 'USER',
        content: cleanQuestion,
        contextSequenceNumber: context.sequenceNumber,
        sourceReferences,
        status: 'COMPLETED',
      },
      {
        role: 'ASSISTANT',
        content: refusalText,
        contextSequenceNumber: context.sequenceNumber,
        sourceReferences,
        provider: 'safety-policy',
        model: 'guard-v1',
        status: 'REJECTED',
        isFallback: false,
      }
    );
    conv.lastActivityAt = new Date();
    await conv.save();

    return {
      conversation: formatConversationPublic(conv),
      answer: {
        content: refusalText,
        contextSequenceNumber: context.sequenceNumber,
        sourceReferences,
        provider: 'safety-policy',
        model: 'guard-v1',
        status: 'REJECTED',
        isFallback: false,
      },
      authoritativeScore: context.innings
        ? `${context.innings.battingShortName} ${context.innings.runs}/${context.innings.wickets} (${context.innings.overs} ov)`
        : `${context.title} (${context.status})`,
    };
  }

  let assistantContent = '';
  let usedProvider = 'deterministic-fallback';
  let usedModel = 'template-v1';
  let msgStatus = 'FALLBACK';
  let isFallback = true;

  if (
    env.aiEnabled &&
    env.aiAnalysisEnabled &&
    Boolean(provider?.getStats?.()?.configured ?? true)
  ) {
    try {
      const prompt = buildAskMatchPrompt({
        context,
        question: cleanQuestion,
        history: conv.messages,
      });
      const aiRes = await provider.generateText({
        ...prompt,
        temperature: 0.25,
      });
      const cleanedAnswer = sanitizeUntrustedText(aiRes.text);

      if (hasContradictoryScoreClaim(cleanedAnswer, context)) {
        const fallback = buildFallbackAskAnswer({
          context,
          question: cleanQuestion,
        });
        assistantContent = `${fallback.answer} (Corrected against authoritative match state because model output conflicted with persisted score.)`;
        usedProvider = 'deterministic-guardrail';
        usedModel = 'score-verifier-v1';
        msgStatus = 'FALLBACK';
        isFallback = true;
      } else {
        assistantContent = cleanedAnswer;
        usedProvider = aiRes.provider;
        usedModel = aiRes.model;
        msgStatus = 'COMPLETED';
        isFallback = false;
      }
    } catch {
      const fallback = buildFallbackAskAnswer({
        context,
        question: cleanQuestion,
      });
      assistantContent = fallback.answer;
      usedProvider = 'deterministic-fallback';
      usedModel = 'template-v1';
      msgStatus = 'FALLBACK';
      isFallback = true;
    }
  } else {
    const fallback = buildFallbackAskAnswer({
      context,
      question: cleanQuestion,
    });
    assistantContent = fallback.answer;
  }

  conv.messages.push(
    {
      role: 'USER',
      content: cleanQuestion,
      contextSequenceNumber: context.sequenceNumber,
      sourceReferences,
      status: 'COMPLETED',
    },
    {
      role: 'ASSISTANT',
      content: assistantContent,
      contextSequenceNumber: context.sequenceNumber,
      sourceReferences,
      provider: usedProvider,
      model: usedModel,
      status: msgStatus,
      isFallback,
    }
  );

  if (conv.messages.length > AI_LIMITS.MAX_CONVERSATION_MESSAGES) {
    conv.messages = conv.messages.slice(-AI_LIMITS.MAX_CONVERSATION_MESSAGES);
  }
  conv.lastActivityAt = new Date();
  await conv.save();

  return {
    conversation: formatConversationPublic(conv),
    answer: {
      content: assistantContent,
      contextSequenceNumber: context.sequenceNumber,
      sourceReferences,
      provider: usedProvider,
      model: usedModel,
      status: msgStatus,
      isFallback,
    },
    authoritativeScore: context.innings
      ? `${context.innings.battingShortName} ${context.innings.runs}/${context.innings.wickets} (${context.innings.overs} ov)`
      : `${context.title} (${context.status})`,
  };
}
