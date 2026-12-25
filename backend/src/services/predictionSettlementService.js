import mongoose from 'mongoose';
import {
  PREDICTION_SCORING_CONFIG,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Achievement } from '../models/Achievement.js';
import { Ball } from '../models/Ball.js';
import { Innings } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { PredictionRound } from '../models/PredictionRound.js';
import { PredictionSettlement } from '../models/PredictionSettlement.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { evaluateAchievementsForUsers } from './achievementService.js';
import {
  computeGlobalRankedEntries,
  invalidateLeaderboardsAfterSettlement,
} from './leaderboardService.js';

function isLeaderboardAndAchievementHookActive() {
  return (
    Boolean(
      mongoose.connection.client && mongoose.connection.readyState === 1
    ) || typeof Achievement.find?.mock !== 'undefined'
  );
}

const ORDERED_BUCKETS = Object.freeze(['0_5', '6_10', '11_PLUS']);

export function calculateBucketFromRuns(runs = 0) {
  const safeRuns = Math.max(0, Number(runs) || 0);
  if (safeRuns <= 5) return '0_5';
  if (safeRuns <= 10) return '6_10';
  return '11_PLUS';
}

export function calculateBucketPoints(selectedBucket, actualBucket) {
  if (!selectedBucket || !actualBucket) return 0;
  if (selectedBucket === actualBucket) {
    return PREDICTION_SCORING_CONFIG.WIN_POINTS;
  }
  const idxSelected = ORDERED_BUCKETS.indexOf(selectedBucket);
  const idxActual = ORDERED_BUCKETS.indexOf(actualBucket);
  if (idxSelected !== -1 && idxActual !== -1 && Math.abs(idxSelected - idxActual) === 1) {
    return PREDICTION_SCORING_CONFIG.ADJACENT_POINTS ?? 3;
  }
  return PREDICTION_SCORING_CONFIG.LOSS_POINTS;
}

export function computeOverMetricsFromBalls(balls = [], targetOverNumber) {
  const targetBallOverIndex = Number(targetOverNumber) - 1;
  const overBalls = balls.filter(
    (b) => !b.isUndone && Number(b.overNumber) === targetBallOverIndex
  );

  let actualRuns = 0;
  let legalBalls = 0;

  for (const ball of overBalls) {
    const ballTotal =
      ball.totalRuns !== undefined && ball.totalRuns !== null
        ? Number(ball.totalRuns)
        : (Number(ball.batterRuns) || 0) + (Number(ball.extras) || 0);
    actualRuns += ballTotal;
    if (ball.isLegalDelivery) {
      legalBalls += 1;
    }
  }

  return {
    targetOverNumber: Number(targetOverNumber),
    targetBallOverIndex,
    totalDeliveries: overBalls.length,
    legalBalls,
    actualRuns,
    actualBucket: calculateBucketFromRuns(actualRuns),
    hasOverStarted: overBalls.length > 0,
    isOverCompleted: legalBalls === 6,
  };
}

export function computeUserStatsFromPredictions(allUserPredictions = []) {
  const settledEntries = allUserPredictions
    .filter((p) => p.status === 'WON' || p.status === 'LOST')
    .sort((a, b) => {
      const ta = new Date(a.settledAt || a.createdAt || 0).getTime();
      const tb = new Date(b.settledAt || b.createdAt || 0).getTime();
      if (ta !== tb) return ta - tb;
      return String(a._id).localeCompare(String(b._id));
    });

  let currentStreak = 0;
  let longestStreak = 0;
  let correctPredictions = 0;

  for (const pred of settledEntries) {
    if (pred.status === 'WON') {
      correctPredictions += 1;
      currentStreak += 1;
      if (currentStreak > longestStreak) {
        longestStreak = currentStreak;
      }
    } else {
      currentStreak = 0;
    }
  }

  const settledPredictions = settledEntries.length;
  const totalPredictions = allUserPredictions.length;
  const accuracyPercentage =
    settledPredictions > 0
      ? Number(((correctPredictions / settledPredictions) * 100).toFixed(2))
      : 0;

  return {
    totalPredictions,
    correctPredictions,
    settledPredictions,
    currentPredictionStreak: currentStreak,
    longestPredictionStreak: longestStreak,
    accuracyPercentage,
  };
}

async function syncAffectedUsersStats(userDeltasMap, session = null) {
  for (const [userId, pointsDelta] of userDeltasMap.entries()) {
    const userQuery = User.findById(userId);
    if (session && typeof userQuery.session === 'function') {
      userQuery.session(session);
    }
    const user = await userQuery;
    if (!user) continue;

    const predsQuery = Prediction.find({ user: userId });
    if (session && typeof predsQuery.session === 'function') {
      predsQuery.session(session);
    }
    const allUserPredictions = await predsQuery;
    const stats = computeUserStatsFromPredictions(allUserPredictions);

    user.points = Math.max(0, (Number(user.points) || 0) + pointsDelta);
    if (pointsDelta > 0) {
      user.lastPointsEarnedAt = new Date();
    }
    user.predictionStreak = stats.currentPredictionStreak;
    user.longestPredictionStreak = stats.longestPredictionStreak;
    user.totalPredictions = stats.totalPredictions;
    user.correctPredictions = stats.correctPredictions;
    user.settledPredictions = stats.settledPredictions;

    await user.save(session ? { session } : undefined);
  }
}

async function emitPredictionOutbox({
  matchId,
  eventType,
  payload,
  session = null,
}) {
  const updatedMatch = await Match.findOneAndUpdate(
    { _id: matchId },
    { $inc: { nextSequenceNumber: 1 } },
    { new: true, ...(session ? { session } : {}) }
  );
  if (!updatedMatch) return null;

  return enqueueOutboxEvent({
    matchId,
    sequenceNumber: updatedMatch.nextSequenceNumber,
    eventType,
    payload,
    session,
  });
}

function buildPublicRoundPayload(round, extra = {}) {
  const obj = typeof round.toObject === 'function' ? round.toObject() : { ...round };
  return {
    roundId: String(obj._id),
    matchId: String(obj.match),
    inningsId: String(obj.innings),
    overNumber: obj.overNumber,
    targetTeamName: obj.targetTeamName || '',
    question: obj.question,
    status: obj.status,
    opensAt: obj.opensAt,
    locksAt: obj.locksAt,
    settledAt: obj.settledAt || null,
    actualRuns: obj.actualRuns ?? null,
    actualBucket: obj.actualBucket ?? null,
    totalParticipants: obj.totalParticipants ?? 0,
    settlementVersion: obj.settlementVersion ?? 0,
    ...extra,
  };
}

/**
 * Atomically settles a completed target over within an existing transaction or new transaction.
 * Idempotent: if already settled with the identical runs & bucket, performs zero duplicate writes.
 */
export async function settleRoundInTransaction({
  round,
  session = null,
  reason = 'Over completed — authoritative settlement',
  allowCorrection = false,
}) {
  const ballsQuery = Ball.find({
    match: round.match,
    innings: round.innings,
    overNumber: round.overNumber - 1,
    isUndone: { $ne: true },
  });
  if (session && typeof ballsQuery.session === 'function') {
    ballsQuery.session(session);
  }
  const overBalls = await ballsQuery;
  const metrics = computeOverMetricsFromBalls(overBalls, round.overNumber);

  if (!metrics.isOverCompleted) {
    throw new ApiError(
      `Over ${round.overNumber} is not yet completed (${metrics.legalBalls}/6 legal balls)`,
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const previousActualRuns = round.actualRuns ?? null;
  const previousBucket = round.actualBucket ?? null;

  // Strict idempotency guard: do not re-settle identical outcome
  if (
    round.status === 'SETTLED' &&
    previousActualRuns === metrics.actualRuns &&
    previousBucket === metrics.actualBucket
  ) {
    return {
      skipped: true,
      round,
      settlement: null,
      emittedEvents: false,
    };
  }

  if (round.status === 'SETTLED' && !allowCorrection) {
    return {
      skipped: true,
      round,
      settlement: null,
      emittedEvents: false,
    };
  }

  if (round.status === 'CANCELLED') {
    throw new ApiError(
      'Cancelled prediction rounds cannot be settled',
      HTTP_STATUS.CONFLICT
    );
  }

  // Ensure round transitions through LOCKED before SETTLED
  if (round.status === 'OPEN') {
    round.status = 'LOCKED';
    await round.save(session ? { session } : undefined);
  }

  const predsQuery = Prediction.find({ round: round._id });
  if (session && typeof predsQuery.session === 'function') {
    predsQuery.session(session);
  }
  const predictions = await predsQuery;

  const userDeltas = new Map();
  let totalReversed = 0;
  let totalAwarded = 0;
  let winnersCount = 0;
  const now = new Date();

  for (const pred of predictions) {
    const prevAward = Number(pred.pointsAwarded) || 0;
    const isWinner = pred.selectedBucket === metrics.actualBucket;
    const newAward = calculateBucketPoints(pred.selectedBucket, metrics.actualBucket);
    if (isWinner) winnersCount += 1;

    const delta = newAward - prevAward;
    if (delta < 0) totalReversed += Math.abs(delta);
    if (newAward > 0 && delta > 0) totalAwarded += delta;
    else if (prevAward !== newAward && newAward > 0) totalAwarded += newAward;

    pred.status = isWinner ? 'WON' : 'LOST';
    pred.pointsAwarded = newAward;
    pred.settledAt = pred.settledAt || now;
    await pred.save(session ? { session } : undefined);

    const uid = String(pred.user);
    userDeltas.set(uid, (userDeltas.get(uid) || 0) + delta);
  }

  if (previousBucket === metrics.actualBucket) {
    totalReversed = 0;
    totalAwarded = 0;
  }

  await syncAffectedUsersStats(userDeltas, session);

  const nextVersion = (Number(round.settlementVersion) || 0) + 1;
  round.status = 'SETTLED';
  round.settledAt = round.settledAt || now;
  round.actualRuns = metrics.actualRuns;
  round.actualBucket = metrics.actualBucket;
  round.settlementVersion = nextVersion;
  await round.save(session ? { session } : undefined);

  const createOpts = session ? { session } : undefined;
  const [audit] = await PredictionSettlement.create(
    [
      {
        round: round._id,
        settlementVersion: nextVersion,
        previousActualRuns,
        newActualRuns: metrics.actualRuns,
        previousBucket,
        newBucket: metrics.actualBucket,
        reason,
        affectedPredictions: predictions.length,
        pointsReversed: totalReversed,
        pointsAwarded: totalAwarded,
        createdAt: now,
      },
    ],
    createOpts
  );

  await emitPredictionOutbox({
    matchId: round.match,
    eventType: WS_SERVER_EVENT_TYPES.PREDICTION_SETTLED,
    payload: buildPublicRoundPayload(round, { winnersCount }),
    session,
  });

  await emitPredictionOutbox({
    matchId: round.match,
    eventType: WS_SERVER_EVENT_TYPES.PREDICTION_STATS_UPDATED,
    payload: {
      roundId: String(round._id),
      overNumber: round.overNumber,
      settlementVersion: nextVersion,
    },
    session,
  });

  if (isLeaderboardAndAchievementHookActive()) {
    const matchQuery = Match.findById(round.match);
    if (session && typeof matchQuery.session === 'function') {
      matchQuery.session(session);
    }
    const matchDoc = await matchQuery;
    const tournamentId = matchDoc?.tournament
      ? String(matchDoc.tournament)
      : null;
    const affectedUserIds = Array.from(userDeltas.keys());

    if (affectedUserIds.length > 0) {
      const globalRanked = await computeGlobalRankedEntries();
      const globalRanksMap = new Map(
        globalRanked.map((entry) => [entry.userId, entry.rank])
      );

      await evaluateAchievementsForUsers({
        userIds: affectedUserIds,
        globalRanksByUserId: globalRanksMap,
        matchId: round.match,
        tournamentId,
        session,
      });

      await emitPredictionOutbox({
        matchId: round.match,
        eventType: WS_SERVER_EVENT_TYPES.LEADERBOARD_UPDATED,
        payload: {
          matchId: String(round.match),
          tournamentId,
          roundId: String(round._id),
          overNumber: round.overNumber,
          settlementVersion: nextVersion,
          affectedUsersCount: affectedUserIds.length,
        },
        session,
      });

      await emitPredictionOutbox({
        matchId: round.match,
        eventType: WS_SERVER_EVENT_TYPES.USER_RANK_CHANGED,
        payload: {
          matchId: String(round.match),
          affectedUserIds,
        },
        session,
      });

      if (tournamentId) {
        await emitPredictionOutbox({
          matchId: round.match,
          eventType: WS_SERVER_EVENT_TYPES.TOURNAMENT_LEADERBOARD_UPDATED,
          payload: {
            tournamentId,
            matchId: String(round.match),
          },
          session,
        });
      }
    }
  }

  return {
    skipped: false,
    round,
    settlement: audit,
    winnersCount,
    emittedEvents: true,
  };
}

/**
 * Administrative or system entry-point to settle a completed PredictionRound atomically.
 */
export async function settleRoundById(
  roundId,
  { reason = 'Administrative settlement check', allowCorrection = false } = {}
) {
  assertValidObjectId(roundId, 'roundId');

  const result = await runInTransaction(async (session) => {
    const roundQuery = PredictionRound.findById(roundId);
    if (session && typeof roundQuery.session === 'function') {
      roundQuery.session(session);
    }
    const round = await roundQuery;
    if (!round) {
      throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
    }

    return settleRoundInTransaction({
      round,
      session,
      reason,
      allowCorrection,
    });
  });

  if (result.emittedEvents) {
    invalidateLeaderboardsAfterSettlement({ matchId: result.round?.match });
    notifyOutboxCommitted();
  }

  return result;
}

/**
 * Cancels an incomplete round and voids its predictions without changing streaks.
 */
export async function cancelRoundInTransaction({
  round,
  reason = 'Innings ended before target over completed',
  session = null,
}) {
  if (round.status === 'CANCELLED') {
    return { skipped: true, round, emittedEvents: false };
  }

  const predsQuery = Prediction.find({ round: round._id });
  if (session && typeof predsQuery.session === 'function') {
    predsQuery.session(session);
  }
  const predictions = await predsQuery;

  const userDeltas = new Map();
  let totalReversed = 0;
  const now = new Date();
  const previousActualRuns = round.actualRuns ?? null;
  const previousBucket = round.actualBucket ?? null;

  for (const pred of predictions) {
    const prevAward = Number(pred.pointsAwarded) || 0;
    if (prevAward > 0) {
      totalReversed += prevAward;
      const uid = String(pred.user);
      userDeltas.set(uid, (userDeltas.get(uid) || 0) - prevAward);
    }
    pred.status = 'VOID';
    pred.pointsAwarded = 0;
    pred.settledAt = now;
    await pred.save(session ? { session } : undefined);
  }

  await syncAffectedUsersStats(userDeltas, session);

  const nextVersion = (Number(round.settlementVersion) || 0) + 1;
  round.status = 'CANCELLED';
  round.cancelledReason = reason;
  round.settledAt = now;
  round.actualRuns = null;
  round.actualBucket = null;
  round.settlementVersion = nextVersion;
  await round.save(session ? { session } : undefined);

  const createOpts = session ? { session } : undefined;
  await PredictionSettlement.create(
    [
      {
        round: round._id,
        settlementVersion: nextVersion,
        previousActualRuns,
        newActualRuns: null,
        previousBucket,
        newBucket: null,
        reason,
        affectedPredictions: predictions.length,
        pointsReversed: totalReversed,
        pointsAwarded: 0,
        createdAt: now,
      },
    ],
    createOpts
  );

  await emitPredictionOutbox({
    matchId: round.match,
    eventType: WS_SERVER_EVENT_TYPES.PREDICTION_CANCELLED,
    payload: buildPublicRoundPayload(round, { reason }),
    session,
  });

  return { skipped: false, round, emittedEvents: true };
}

/**
 * Cancels all incomplete OPEN or LOCKED rounds for an innings (or entire match).
 */
export async function cancelIncompleteRounds({
  matchId,
  inningsId = null,
  reason = 'Innings completed before target over finished',
  session = null,
}) {
  const filter = {
    match: matchId,
    ...(inningsId ? { innings: inningsId } : {}),
    status: { $in: ['OPEN', 'LOCKED'] },
  };
  const roundsQuery = PredictionRound.find(filter);
  if (session && typeof roundsQuery.session === 'function') {
    roundsQuery.session(session);
  }
  const rounds = await roundsQuery;

  let anyCancelled = false;
  for (const round of rounds) {
    const ballsQuery = Ball.find({
      match: round.match,
      innings: round.innings,
      overNumber: round.overNumber - 1,
      isUndone: { $ne: true },
    });
    if (session && typeof ballsQuery.session === 'function') {
      ballsQuery.session(session);
    }
    const overBalls = await ballsQuery;
    const metrics = computeOverMetricsFromBalls(overBalls, round.overNumber);

    if (metrics.isOverCompleted) {
      await settleRoundInTransaction({
        round,
        session,
        reason: 'Final over completed — settled before innings close',
      });
    } else {
      const res = await cancelRoundInTransaction({
        round,
        reason,
        session,
      });
      if (!res.skipped) anyCancelled = true;
    }
  }

  return anyCancelled;
}

/**
 * Reconciles prediction settlement when a delivery is undone or corrected in `affectedBallOverIndex`.
 */
export async function reconcilePredictionAfterBallChange({
  matchId,
  inningsId,
  affectedBallOverIndex,
  reason = 'Scoring undo or correction',
  session = null,
}) {
  const targetOverNumber = Number(affectedBallOverIndex) + 1;
  const roundQuery = PredictionRound.findOne({
    match: matchId,
    innings: inningsId,
    overNumber: targetOverNumber,
  });
  if (session && typeof roundQuery.session === 'function') {
    roundQuery.session(session);
  }
  const round = await roundQuery;
  if (!round || round.status === 'CANCELLED') {
    return { reconciled: false, emittedEvents: false };
  }

  const ballsQuery = Ball.find({
    match: matchId,
    innings: inningsId,
    overNumber: affectedBallOverIndex,
    isUndone: { $ne: true },
  });
  if (session && typeof ballsQuery.session === 'function') {
    ballsQuery.session(session);
  }
  const overBalls = await ballsQuery;
  const metrics = computeOverMetricsFromBalls(overBalls, targetOverNumber);

  // Case 1: Round was already SETTLED
  if (round.status === 'SETTLED') {
    if (metrics.isOverCompleted) {
      // Re-settle with new authoritative runs/bucket (idempotent if bucket & runs unchanged)
      const res = await settleRoundInTransaction({
        round,
        session,
        reason,
        allowCorrection: true,
      });
      return { reconciled: !res.skipped, emittedEvents: res.emittedEvents };
    }

    // Over dropped below 6 legal deliveries (e.g., 6th ball was undone) -> reverse previous settlement safely!
    const predsQuery = Prediction.find({ round: round._id });
    if (session && typeof predsQuery.session === 'function') {
      predsQuery.session(session);
    }
    const predictions = await predsQuery;

    const userDeltas = new Map();
    let pointsReversed = 0;
    const prevRuns = round.actualRuns ?? null;
    const prevBucket = round.actualBucket ?? null;

    for (const pred of predictions) {
      const prevAward = Number(pred.pointsAwarded) || 0;
      if (prevAward > 0) {
        pointsReversed += prevAward;
        const uid = String(pred.user);
        userDeltas.set(uid, (userDeltas.get(uid) || 0) - prevAward);
      }
      pred.status = 'ACTIVE';
      pred.pointsAwarded = 0;
      pred.settledAt = null;
      await pred.save(session ? { session } : undefined);
    }

    await syncAffectedUsersStats(userDeltas, session);

    const nextVersion = (Number(round.settlementVersion) || 0) + 1;
    round.status = metrics.hasOverStarted ? 'LOCKED' : 'OPEN';
    round.settledAt = null;
    round.actualRuns = null;
    round.actualBucket = null;
    round.settlementVersion = nextVersion;
    await round.save(session ? { session } : undefined);

    const createOpts = session ? { session } : undefined;
    await PredictionSettlement.create(
      [
        {
          round: round._id,
          settlementVersion: nextVersion,
          previousActualRuns: prevRuns,
          newActualRuns: null,
          previousBucket: prevBucket,
          newBucket: null,
          reason,
          affectedPredictions: predictions.length,
          pointsReversed,
          pointsAwarded: 0,
          createdAt: new Date(),
        },
      ],
      createOpts
    );

    await emitPredictionOutbox({
      matchId,
      eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_UPDATED,
      payload: buildPublicRoundPayload(round, { reason }),
      session,
    });

    await emitPredictionOutbox({
      matchId,
      eventType: WS_SERVER_EVENT_TYPES.PREDICTION_STATS_UPDATED,
      payload: {
        roundId: String(round._id),
        overNumber: round.overNumber,
        settlementVersion: nextVersion,
      },
      session,
    });

    return { reconciled: true, emittedEvents: true };
  }

  return { reconciled: false, emittedEvents: false };
}

export { emitPredictionOutbox, buildPublicRoundPayload };
