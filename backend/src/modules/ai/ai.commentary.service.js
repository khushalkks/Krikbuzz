import { WS_SERVER_EVENT_TYPES } from '../../constants/appConstants.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { env } from '../../config/env.js';
import { Ball } from '../../models/Ball.js';
import { Match } from '../../models/Match.js';
import { ApiError } from '../../utils/ApiError.js';
import { resolveMatchObjectId } from '../../utils/matchResolver.js';
import { assertValidObjectId } from '../../utils/objectId.js';
import { enqueueOutboxEvent } from '../../utils/outboxHelper.js';
import { notifyOutboxCommitted } from '../../websocket/outboxPublisher.js';
import {
  AI_LIMITS,
  AI_PROMPT_VERSION,
} from './ai.constants.js';
import { buildMatchContext } from './ai.context.builder.js';
import { buildFallbackCommentary } from './ai.fallback.service.js';
import { geminiProvider } from './ai.gemini.provider.js';
import { AICommentary } from './ai.model.js';
import { buildCommentaryPrompt, sanitizeUntrustedText } from './ai.prompt.builder.js';

export function classifyDeliveryPriority(ball) {
  if (!ball) return 'LOW';
  if (ball.isWicket) return 'HIGH';
  if (Number(ball.batterRuns) === 4 || Number(ball.batterRuns) === 6) {
    return 'HIGH';
  }
  if (ball.isLegalDelivery && Number(ball.deliveryNumber) === 6) {
    return 'MEDIUM';
  }
  if (ball.extraType && ball.extraType !== 'NONE') {
    return 'MEDIUM';
  }
  return 'LOW';
}

function doesCommentaryContradictBall(text, ball) {
  const lower = String(text || '').toLowerCase();
  if (!ball.isWicket && /\b(?:out!|bowled!|caught!|lbw!|stumped!|wicket falls)\b/.test(lower)) {
    return true;
  }
  if (Number(ball.batterRuns) !== 6 && /\b(?:hit for six|six runs|smashes a six|maximum)\b/.test(lower)) {
    return true;
  }
  if (Number(ball.batterRuns) !== 4 && /\b(?:races away for four|boundary!|hits a four)\b/.test(lower)) {
    return true;
  }
  if (Number(ball.totalRuns) > 0 && /\b(?:dot ball|no run scored)\b/.test(lower)) {
    return true;
  }
  return false;
}

async function emitCommentaryOutboxEvent({ matchId, eventType, doc }) {
  const updatedMatch = await Match.findOneAndUpdate(
    { _id: matchId },
    { $inc: { nextSequenceNumber: 1 } },
    { new: true }
  );
  if (!updatedMatch) return;

  await enqueueOutboxEvent({
    matchId,
    sequenceNumber: updatedMatch.nextSequenceNumber,
    eventType,
    payload: {
      commentaryId: String(doc._id),
      ballId: String(doc.ball),
      inningsId: String(doc.innings),
      ballSequenceNumber: doc.ballSequenceNumber,
      commentary: doc.commentary,
      style: doc.commentaryStyle,
      status: doc.status,
      provider: doc.provider,
      model: doc.model,
      isFallback: Boolean(doc.isFallback),
      generatedAt: doc.generatedAt || doc.createdAt,
    },
  });
  notifyOutboxCommitted();
}

/**
 * Generates grounded ball-by-ball commentary asynchronously or on explicit request.
 * Never mutates Match/Ball/Innings scores.
 */
export async function generateBallCommentary({
  matchId,
  ballId = null,
  style = 'PROFESSIONAL',
  forceRegenerate = false,
  skipStaleCheck = false,
  provider = geminiProvider,
} = {}) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');

  const context = await buildMatchContext(resolvedMatchId);

  let targetBallDoc = null;
  if (ballId) {
    assertValidObjectId(ballId, 'ballId');
    targetBallDoc = await Ball.findById(ballId)
      .populate('striker', 'fullName shortName')
      .populate('bowler', 'fullName shortName')
      .populate('dismissedPlayer', 'fullName shortName');
  } else {
    targetBallDoc = await Ball.findOne({
      match: resolvedMatchId,
      isUndone: { $ne: true },
    })
      .populate('striker', 'fullName shortName')
      .populate('bowler', 'fullName shortName')
      .populate('dismissedPlayer', 'fullName shortName')
      .sort({ sequenceNumber: -1 });
  }

  if (!targetBallDoc || String(targetBallDoc.match) !== String(resolvedMatchId)) {
    throw new ApiError(
      'No committed delivery found for AI commentary generation',
      HTTP_STATUS.NOT_FOUND
    );
  }

  if (targetBallDoc.isUndone) {
    throw new ApiError(
      'Cannot generate commentary for an undone delivery',
      HTTP_STATUS.CONFLICT
    );
  }

  const resolvedBallId = String(targetBallDoc._id);
  const ballSeq = Number(targetBallDoc.sequenceNumber) || 1;
  const idempotencyKey = `comm:${resolvedMatchId}:${resolvedBallId}:${style}:${AI_PROMPT_VERSION}`;

  const existing = await AICommentary.findOne({ idempotencyKey });
  if (existing && existing.status === 'GENERATED' && !forceRegenerate) {
    return {
      deduplicated: true,
      commentary: existing,
    };
  }

  const hydratedBall = {
    ...(typeof targetBallDoc.toObject === 'function'
      ? targetBallDoc.toObject()
      : targetBallDoc),
    strikerName:
      targetBallDoc.striker?.shortName ||
      targetBallDoc.striker?.fullName ||
      'Batter',
    bowlerName:
      targetBallDoc.bowler?.shortName ||
      targetBallDoc.bowler?.fullName ||
      'Bowler',
    dismissedName:
      targetBallDoc.dismissedPlayer?.shortName ||
      targetBallDoc.dismissedPlayer?.fullName ||
      null,
  };

  const priority = classifyDeliveryPriority(hydratedBall);
  const lag = Math.max(0, Number(context.sequenceNumber || 0) - ballSeq);

  // Guard stale context generation when match has advanced significantly past target ball
  if (!skipStaleCheck && lag > AI_LIMITS.STALE_SEQUENCE_LAG_THRESHOLD) {
    const staleDoc = existing
      ? Object.assign(existing, {
          status: 'STALE',
          failureReason: `Match context advanced by ${lag} events beyond delivery #${ballSeq}.`,
        })
      : await AICommentary.create({
          match: resolvedMatchId,
          innings: hydratedBall.innings,
          ball: resolvedBallId,
          ballSequenceNumber: ballSeq,
          idempotencyKey,
          commentaryStyle: style,
          priority,
          status: 'STALE',
          failureReason: `Match context advanced by ${lag} events beyond delivery #${ballSeq}.`,
        });
    if (existing) await staleDoc.save();
    return {
      deduplicated: false,
      stale: true,
      commentary: staleDoc,
    };
  }

  const shouldUseGemini =
    env.aiEnabled &&
    env.aiCommentaryEnabled &&
    (priority !== 'LOW' || forceRegenerate) &&
    Boolean(provider?.getStats?.()?.configured ?? true);

  let finalCommentaryText = '';
  let usedProvider = 'deterministic-template';
  let usedModel = 'template-v1';
  let isFallback = false;
  let failureReason = '';
  let nextStatus = 'GENERATED';

  if (shouldUseGemini) {
    try {
      const prompt = buildCommentaryPrompt({
        context,
        ball: hydratedBall,
        style,
      });
      const aiRes = await provider.generateText({
        ...prompt,
        maxTokens: 160,
        temperature: style === 'ENERGETIC' ? 0.45 : 0.25,
      });
      const cleaned = sanitizeUntrustedText(aiRes.text);
      if (!cleaned || doesCommentaryContradictBall(cleaned, hydratedBall)) {
        throw new Error('AI commentary failed factual delivery consistency check');
      }
      finalCommentaryText = cleaned;
      usedProvider = aiRes.provider;
      usedModel = aiRes.model;
      isFallback = false;
    } catch (err) {
      failureReason = err?.message || 'Gemini commentary generation failed';
      finalCommentaryText = buildFallbackCommentary({
        ball: hydratedBall,
        context,
        style,
      });
      usedProvider = 'deterministic-fallback';
      usedModel = 'template-v1';
      isFallback = true;
    }
  } else {
    finalCommentaryText = buildFallbackCommentary({
      ball: hydratedBall,
      context,
      style,
    });
    usedProvider =
      env.aiEnabled && env.aiCommentaryEnabled
        ? 'deterministic-priority'
        : 'deterministic-fallback';
    usedModel = 'template-v1';
    isFallback = !(env.aiEnabled && env.aiCommentaryEnabled);
  }

  let savedDoc;
  if (existing) {
    existing.commentary = finalCommentaryText;
    existing.priority = priority;
    existing.provider = usedProvider;
    existing.model = usedModel;
    existing.status = nextStatus;
    existing.isFallback = isFallback;
    existing.failureReason = failureReason;
    existing.generatedAt = new Date();
    savedDoc = await existing.save();
  } else {
    savedDoc = await AICommentary.create({
      match: resolvedMatchId,
      innings: hydratedBall.innings,
      ball: resolvedBallId,
      ballSequenceNumber: ballSeq,
      idempotencyKey,
      commentary: finalCommentaryText,
      commentaryStyle: style,
      priority,
      provider: usedProvider,
      model: usedModel,
      promptVersion: AI_PROMPT_VERSION,
      status: nextStatus,
      isFallback,
      failureReason,
      generatedAt: new Date(),
    });
  }

  const eventType = existing
    ? WS_SERVER_EVENT_TYPES.AI_COMMENTARY_UPDATED
    : WS_SERVER_EVENT_TYPES.AI_COMMENTARY_CREATED;

  await emitCommentaryOutboxEvent({
    matchId: resolvedMatchId,
    eventType,
    doc: savedDoc,
  });

  if (failureReason) {
    await emitCommentaryOutboxEvent({
      matchId: resolvedMatchId,
      eventType: WS_SERVER_EVENT_TYPES.AI_COMMENTARY_FAILED,
      doc: {
        ...(typeof savedDoc.toObject === 'function'
          ? savedDoc.toObject()
          : savedDoc),
        commentary: failureReason,
        status: 'FAILED',
      },
    }).catch(() => {});
  }

  return {
    deduplicated: false,
    commentary: savedDoc,
  };
}

export async function listMatchCommentary(
  matchId,
  { style = null, limit = 24, page = 1 } = {}
) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');
  const filter = {
    match: resolvedMatchId,
    status: { $in: ['GENERATED', 'STALE'] },
    ...(style ? { commentaryStyle: style } : {}),
  };

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AICommentary.find(filter)
      .sort({ ballSequenceNumber: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    AICommentary.countDocuments(filter),
  ]);

  return {
    commentary: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getLatestMatchCommentary(matchId) {
  const resolvedMatchId = await resolveMatchObjectId(matchId, 'matchId');
  const latest = await AICommentary.findOne({
    match: resolvedMatchId,
    status: 'GENERATED',
  }).sort({ ballSequenceNumber: -1, createdAt: -1 });

  return latest || null;
}
