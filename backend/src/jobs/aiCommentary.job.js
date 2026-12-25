import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { aiCacheService } from '../modules/ai/ai.cache.service.js';
import { generateBallCommentary } from '../modules/ai/ai.commentary.service.js';
import { AI_PROMPT_VERSION } from '../modules/ai/ai.constants.js';
import { AICommentary } from '../modules/ai/ai.model.js';

const pendingTimers = new Set();
const jobStats = {
  scheduledCount: 0,
  completedCount: 0,
  failedCount: 0,
  lastError: null,
};

export function getCommentaryJobStats() {
  return {
    pendingInMemory: pendingTimers.size,
    ...jobStats,
  };
}

function isCommentaryPersistenceReady() {
  return (
    mongoose.connection.readyState === 1 ||
    typeof AICommentary.create?.mock !== 'undefined'
  );
}

/**
 * Schedules non-blocking asynchronous AI commentary generation after a committed delivery.
 * Persists a PENDING marker first so unfinished jobs recover on server restart.
 */
export function scheduleBallCommentaryJob({
  matchId,
  inningsId,
  ballId,
  sequenceNumber,
  style = 'PROFESSIONAL',
} = {}) {
  aiCacheService.invalidateMatch(matchId);

  if (!env.aiEnabled || !env.aiCommentaryEnabled || !isCommentaryPersistenceReady()) {
    return null;
  }

  const idempotencyKey = `comm:${matchId}:${ballId}:${style}:${AI_PROMPT_VERSION}`;

  const timer = setTimeout(async () => {
    pendingTimers.delete(timer);
    try {
      await AICommentary.findOneAndUpdate(
        { idempotencyKey },
        {
          $setOnInsert: {
            match: matchId,
            innings: inningsId,
            ball: ballId,
            ballSequenceNumber: Number(sequenceNumber) || 1,
            idempotencyKey,
            commentaryStyle: style,
            status: 'PENDING',
          },
        },
        { upsert: true, new: true }
      ).catch(() => null);

      await generateBallCommentary({
        matchId: String(matchId),
        ballId: String(ballId),
        style,
      });
      jobStats.completedCount += 1;
    } catch (err) {
      jobStats.failedCount += 1;
      jobStats.lastError = {
        at: new Date().toISOString(),
        message: String(err?.message || 'Commentary job error').slice(0, 160),
      };
    }
  }, 15);

  jobStats.scheduledCount += 1;

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  pendingTimers.add(timer);
  return timer;
}

/**
 * Recovers any PENDING commentary jobs persisted prior to a backend restart.
 */
export async function recoverPendingCommentaryJobs({ limit = 20 } = {}) {
  if (!env.aiEnabled || !env.aiCommentaryEnabled || !isCommentaryPersistenceReady()) {
    return 0;
  }

  const pendingDocs = await AICommentary.find({ status: 'PENDING' })
    .sort({ createdAt: 1 })
    .limit(limit);

  let recovered = 0;
  for (const job of pendingDocs) {
    try {
      await generateBallCommentary({
        matchId: String(job.match),
        ballId: String(job.ball),
        style: job.commentaryStyle || 'PROFESSIONAL',
      });
      recovered += 1;
    } catch {
      // Individual failures remain isolated
    }
  }
  return recovered;
}
