import mongoose from 'mongoose';
import {
  FORMAT_MAX_OVERS,
  PREDICTION_SCORING_CONFIG,
  WS_SERVER_EVENT_TYPES,
} from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Ball } from '../models/Ball.js';
import { Innings } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { PredictionRound } from '../models/PredictionRound.js';
import { Team } from '../models/Team.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { resolveMatchObjectId } from '../utils/matchResolver.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import {
  buildPublicRoundPayload,
  cancelIncompleteRounds,
  cancelRoundInTransaction,
  computeUserStatsFromPredictions,
  emitPredictionOutbox,
  settleRoundInTransaction,
} from './predictionSettlementService.js';

export function isPredictionStoreAvailable() {
  return (
    Boolean(
      mongoose.connection.client && mongoose.connection.readyState === 1
    ) || typeof PredictionRound.findOne?.mock !== 'undefined'
  );
}

async function buildBucketCountsForRound(roundId, session = null) {
  const predsQuery = Prediction.find({ round: roundId });
  if (session && typeof predsQuery.session === 'function') {
    predsQuery.session(session);
  }
  const preds = await predsQuery;
  const counts = { '0_5': 0, '6_10': 0, '11_PLUS': 0 };
  for (const p of preds) {
    if (counts[p.selectedBucket] !== undefined) {
      counts[p.selectedBucket] += 1;
    }
  }
  return counts;
}

function formatPredictionRoundResponse(roundDoc, extra = {}) {
  const obj =
    typeof roundDoc.toObject === 'function'
      ? roundDoc.toObject()
      : { ...roundDoc };
  return {
    ...obj,
    id: String(obj._id),
    serverTime: new Date().toISOString(),
    ...extra,
  };
}

/**
 * Idempotently opens the prediction round for `targetOverNumber` if valid and absent.
 */
export async function ensurePredictionRoundInTransaction({
  match,
  innings,
  targetOverNumber,
  windowSeconds = PREDICTION_SCORING_CONFIG.DEFAULT_WINDOW_SECONDS,
  customQuestion = null,
  session = null,
}) {
  if (!match || match.status !== 'LIVE') {
    return { created: false, round: null };
  }
  if (!innings || innings.inningsStatus !== 'IN_PROGRESS' || (innings.wickets ?? 0) >= 10) {
    return { created: false, round: null };
  }

  const maxOvers = FORMAT_MAX_OVERS[match.format] ?? null;
  if (maxOvers !== null && targetOverNumber > maxOvers) {
    return { created: false, round: null };
  }
  if (targetOverNumber < 1) {
    return { created: false, round: null };
  }

  // Never create if target over has already started or completed
  const existingBallQuery = Ball.findOne({
    match: match._id,
    innings: innings._id,
    overNumber: targetOverNumber - 1,
    isUndone: { $ne: true },
  });
  if (session && typeof existingBallQuery.session === 'function') {
    existingBallQuery.session(session);
  }
  const alreadyBowled = await existingBallQuery;
  if (alreadyBowled) {
    return { created: false, round: null };
  }

  const existingRoundQuery = PredictionRound.findOne({
    match: match._id,
    innings: innings._id,
    overNumber: targetOverNumber,
  });
  if (session && typeof existingRoundQuery.session === 'function') {
    existingRoundQuery.session(session);
  }
  const existingRound = await existingRoundQuery;
  if (existingRound) {
    return { created: false, round: existingRound };
  }

  const teamQuery = Team.findById(innings.battingTeam);
  if (session && typeof teamQuery.session === 'function') {
    teamQuery.session(session);
  }
  const battingTeam = await teamQuery;
  const teamLabel = battingTeam?.name || battingTeam?.shortName || 'Batting team';

  const now = new Date();
  const locksAt = new Date(now.getTime() + Number(windowSeconds) * 1000);
  const question =
    customQuestion?.trim() ||
    `How many runs will ${teamLabel} score in Over ${targetOverNumber}?`;

  const createOpts = session ? { session } : undefined;
  let created;
  try {
    const [doc] = await PredictionRound.create(
      [
        {
          match: match._id,
          innings: innings._id,
          overNumber: targetOverNumber,
          targetTeam: innings.battingTeam,
          targetTeamName: teamLabel,
          question,
          status: 'OPEN',
          opensAt: now,
          locksAt,
          totalParticipants: 0,
          settlementVersion: 0,
        },
      ],
      createOpts
    );
    created = doc;
  } catch (err) {
    if (err?.code === 11000) {
      const raced = await PredictionRound.findOne({
        match: match._id,
        innings: innings._id,
        overNumber: targetOverNumber,
      });
      return { created: false, round: raced };
    }
    throw err;
  }

  await emitPredictionOutbox({
    matchId: match._id,
    eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_CREATED,
    payload: buildPublicRoundPayload(created),
    session,
  });

  return { created: true, round: created };
}

/**
 * Called atomically inside submitDelivery BEFORE finalizing over state:
 * Locks any OPEN round for the over that just received a delivery.
 */
export async function lockOverRoundOnDelivery({
  matchId,
  inningsId,
  ballOverIndex,
  session = null,
}) {
  const targetOverNumber = Number(ballOverIndex) + 1;
  const updated = await PredictionRound.findOneAndUpdate(
    {
      match: matchId,
      innings: inningsId,
      overNumber: targetOverNumber,
      status: 'OPEN',
    },
    { $set: { status: 'LOCKED' } },
    { new: true, ...(session ? { session } : {}) }
  );

  if (!updated) return null;

  await emitPredictionOutbox({
    matchId,
    eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_LOCKED,
    payload: buildPublicRoundPayload(updated),
    session,
  });

  return updated;
}

export async function handleDeliveryPredictionLifecycle({
  match,
  innings,
  ballOverIndex,
  overCompleted,
  session = null,
}) {
  if (!isPredictionStoreAvailable()) {
    return;
  }

  await lockOverRoundOnDelivery({
    matchId: match._id,
    inningsId: innings._id,
    ballOverIndex,
    session,
  });

  if (overCompleted) {
    const completedOverNumber = Number(ballOverIndex) + 1;
    const roundQuery = PredictionRound.findOne({
      match: match._id,
      innings: innings._id,
      overNumber: completedOverNumber,
    });
    if (session && typeof roundQuery.session === 'function') {
      roundQuery.session(session);
    }
    const targetRound = await roundQuery;
    if (
      targetRound &&
      (targetRound.status === 'OPEN' || targetRound.status === 'LOCKED')
    ) {
      await settleRoundInTransaction({
        round: targetRound,
        session,
        reason: `Over ${completedOverNumber} completed`,
      });
    }
  }

  if ((innings.wickets ?? 0) >= 10) {
    await cancelIncompleteRounds({
      matchId: match._id,
      inningsId: innings._id,
      reason: 'Innings ended all out before target over completed',
      session,
    });
    return;
  }

  await ensurePredictionRoundInTransaction({
    match,
    innings,
    targetOverNumber: Number(ballOverIndex) + 2,
    session,
  });
}

export async function createAdminPredictionRound(payload) {
  assertValidObjectId(payload.matchId, 'matchId');
  if (payload.inningsId) {
    assertValidObjectId(payload.inningsId, 'inningsId');
  }

  const res = await runInTransaction(async (session) => {
    const matchQuery = Match.findById(payload.matchId);
    if (session && typeof matchQuery.session === 'function') {
      matchQuery.session(session);
    }
    const match = await matchQuery;
    if (!match) {
      throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
    }
    if (match.status !== 'LIVE') {
      throw new ApiError(
        'Prediction rounds can only be created for LIVE matches',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const inningsFilter = payload.inningsId
      ? { _id: payload.inningsId, match: payload.matchId }
      : { match: payload.matchId, inningsStatus: 'IN_PROGRESS' };
    const inningsQuery = Innings.findOne(inningsFilter);
    if (session && typeof inningsQuery.session === 'function') {
      inningsQuery.session(session);
    }
    const innings = await inningsQuery;
    if (!innings) {
      throw new ApiError(
        'Active IN_PROGRESS innings not found for this match',
        HTTP_STATUS.NOT_FOUND
      );
    }
    if (innings.inningsStatus !== 'IN_PROGRESS') {
      throw new ApiError(
        'Innings must be IN_PROGRESS to create a prediction round',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const maxOvers = FORMAT_MAX_OVERS[match.format] ?? null;
    if (maxOvers !== null && payload.overNumber > maxOvers) {
      throw new ApiError(
        `overNumber ${payload.overNumber} exceeds ${match.format} limit of ${maxOvers} overs`,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const dupQuery = PredictionRound.findOne({
      match: match._id,
      innings: innings._id,
      overNumber: payload.overNumber,
    });
    if (session && typeof dupQuery.session === 'function') {
      dupQuery.session(session);
    }
    const existing = await dupQuery;
    if (existing) {
      throw new ApiError(
        `Prediction round already exists for Over ${payload.overNumber}`,
        HTTP_STATUS.CONFLICT
      );
    }

    const startedBallQuery = Ball.findOne({
      match: match._id,
      innings: innings._id,
      overNumber: payload.overNumber - 1,
      isUndone: { $ne: true },
    });
    if (session && typeof startedBallQuery.session === 'function') {
      startedBallQuery.session(session);
    }
    const startedBall = await startedBallQuery;
    if (startedBall) {
      throw new ApiError(
        `Cannot open round for Over ${payload.overNumber} because deliveries have already started`,
        HTTP_STATUS.CONFLICT
      );
    }

    return ensurePredictionRoundInTransaction({
      match,
      innings,
      targetOverNumber: payload.overNumber,
      windowSeconds: payload.windowSeconds,
      customQuestion: payload.question,
      session,
    });
  });

  if (res.created) {
    notifyOutboxCommitted();
  }

  return formatPredictionRoundResponse(res.round);
}

export async function lockAdminPredictionRound(roundId) {
  assertValidObjectId(roundId, 'roundId');

  const res = await runInTransaction(async (session) => {
    const roundQuery = PredictionRound.findById(roundId);
    if (session && typeof roundQuery.session === 'function') {
      roundQuery.session(session);
    }
    const round = await roundQuery;
    if (!round) {
      throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
    }
    if (round.status === 'SETTLED' || round.status === 'CANCELLED') {
      throw new ApiError(
        `Cannot lock a round with status ${round.status}`,
        HTTP_STATUS.CONFLICT
      );
    }
    if (round.status === 'LOCKED') {
      return { round, changed: false };
    }

    round.status = 'LOCKED';
    round.locksAt = new Date();
    await round.save(session ? { session } : undefined);

    await emitPredictionOutbox({
      matchId: round.match,
      eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_LOCKED,
      payload: buildPublicRoundPayload(round),
      session,
    });

    return { round, changed: true };
  });

  if (res.changed) {
    notifyOutboxCommitted();
  }
  return formatPredictionRoundResponse(res.round);
}

export async function cancelAdminPredictionRound(roundId, reason) {
  assertValidObjectId(roundId, 'roundId');

  const res = await runInTransaction(async (session) => {
    const roundQuery = PredictionRound.findById(roundId);
    if (session && typeof roundQuery.session === 'function') {
      roundQuery.session(session);
    }
    const round = await roundQuery;
    if (!round) {
      throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
    }
    return cancelRoundInTransaction({ round, reason, session });
  });

  if (res.emittedEvents) {
    notifyOutboxCommitted();
  }
  return formatPredictionRoundResponse(res.round);
}

export async function getActiveRoundsForMatch(matchId) {
  const resolvedId = await resolveMatchObjectId(matchId, 'matchId');

  const match = await Match.findById(resolvedId)
    .populate('teamA', 'name shortName')
    .populate('teamB', 'name shortName');
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  // Lazy server-clock lock sync: if an OPEN round passed locksAt on the server, lock it atomically
  const now = new Date();
  const expiredOpenRounds = await PredictionRound.find({
    match: resolvedId,
    status: 'OPEN',
    locksAt: { $lte: now },
  });

  for (const expired of expiredOpenRounds) {
    const locked = await PredictionRound.findOneAndUpdate(
      { _id: expired._id, status: 'OPEN', locksAt: { $lte: now } },
      { $set: { status: 'LOCKED' } },
      { new: true }
    );
    if (locked) {
      await emitPredictionOutbox({
        matchId: locked.match,
        eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_LOCKED,
        payload: buildPublicRoundPayload(locked),
      });
      notifyOutboxCommitted();
    }
  }

  const rounds = await PredictionRound.find({
    match: resolvedId,
    status: { $in: ['OPEN', 'LOCKED', 'SETTLED'] },
  }).sort({ overNumber: -1 }).limit(10);

  const enriched = await Promise.all(
    rounds.map(async (r) =>
      formatPredictionRoundResponse(r, {
        bucketCounts: await buildBucketCountsForRound(r._id),
      })
    )
  );

  return {
    match,
    rounds: enriched,
  };
}

export async function getPredictionRoundDetails(roundId) {
  assertValidObjectId(roundId, 'roundId');
  const round = await PredictionRound.findById(roundId);
  if (!round) {
    throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
  }

  const now = new Date();
  if (round.status === 'OPEN' && now >= new Date(round.locksAt)) {
    const locked = await PredictionRound.findOneAndUpdate(
      { _id: roundId, status: 'OPEN', locksAt: { $lte: now } },
      { $set: { status: 'LOCKED' } },
      { new: true }
    );
    if (locked) {
      await emitPredictionOutbox({
        matchId: locked.match,
        eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_LOCKED,
        payload: buildPublicRoundPayload(locked),
      });
      notifyOutboxCommitted();
      return formatPredictionRoundResponse(locked, {
        bucketCounts: await buildBucketCountsForRound(locked._id),
      });
    }
  }

  return formatPredictionRoundResponse(round, {
    bucketCounts: await buildBucketCountsForRound(round._id),
  });
}

export async function getUserPredictionForRound(roundId, userId) {
  assertValidObjectId(roundId, 'roundId');
  const round = await PredictionRound.findById(roundId);
  if (!round) {
    throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
  }
  const prediction = await Prediction.findOne({
    round: roundId,
    user: userId,
  });
  return {
    round: formatPredictionRoundResponse(round),
    prediction: prediction || null,
  };
}

export async function submitOrUpdatePrediction({
  roundId,
  userId,
  selectedBucket,
  isEdit = false,
}) {
  assertValidObjectId(roundId, 'roundId');

  // Pre-transaction authoritative server lock enforcement so expired locks persist cleanly
  const preCheckRound = await PredictionRound.findById(roundId);
  if (!preCheckRound) {
    throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
  }
  const preNow = new Date();
  const preStartedBall = await Ball.findOne({
    match: preCheckRound.match,
    innings: preCheckRound.innings,
    overNumber: preCheckRound.overNumber - 1,
    isUndone: { $ne: true },
  });

  if (
    preCheckRound.status === 'OPEN' &&
    (preNow >= new Date(preCheckRound.locksAt) || preStartedBall)
  ) {
    const autoLocked = await PredictionRound.findOneAndUpdate(
      { _id: roundId, status: 'OPEN' },
      { $set: { status: 'LOCKED' } },
      { new: true }
    );
    if (autoLocked) {
      await emitPredictionOutbox({
        matchId: autoLocked.match,
        eventType: WS_SERVER_EVENT_TYPES.PREDICTION_ROUND_LOCKED,
        payload: buildPublicRoundPayload(autoLocked),
      });
      notifyOutboxCommitted();
    }
    throw new ApiError(
      'Prediction window has locked for this over',
      HTTP_STATUS.CONFLICT
    );
  }

  if (preCheckRound.status !== 'OPEN') {
    throw new ApiError(
      `Predictions cannot be submitted or edited when round is ${preCheckRound.status}`,
      HTTP_STATUS.CONFLICT
    );
  }

  const result = await runInTransaction(async (session) => {
    const roundQuery = PredictionRound.findById(roundId);
    if (session && typeof roundQuery.session === 'function') {
      roundQuery.session(session);
    }
    const round = await roundQuery;
    if (!round) {
      throw new ApiError('Prediction round not found', HTTP_STATUS.NOT_FOUND);
    }

    const now = new Date();
    if (round.status !== 'OPEN' || now >= new Date(round.locksAt)) {
      throw new ApiError(
        'Prediction window has locked for this over',
        HTTP_STATUS.CONFLICT
      );
    }

    const existingQuery = Prediction.findOne({ user: userId, round: roundId });
    if (session && typeof existingQuery.session === 'function') {
      existingQuery.session(session);
    }
    const existing = await existingQuery;

    if (!existing && isEdit) {
      // Allow PUT on existing prediction cleanly; or create if PUT? Let's allow both PUT update and clarify duplicate POST!
    }

    if (existing && !isEdit) {
      throw new ApiError(
        'You have already submitted a prediction for this round',
        HTTP_STATUS.CONFLICT
      );
    }

    // Atomic conditional guard against concurrent lock race
    const guardedRound = await PredictionRound.findOneAndUpdate(
      { _id: roundId, status: 'OPEN', locksAt: { $gt: now } },
      existing ? {} : { $inc: { totalParticipants: 1 } },
      { new: true, ...(session ? { session } : {}) }
    );
    if (!guardedRound) {
      throw new ApiError(
        'Prediction window locked before submission could complete',
        HTTP_STATUS.CONFLICT
      );
    }

    let predictionDoc;
    if (existing) {
      existing.selectedBucket = selectedBucket;
      await existing.save(session ? { session } : undefined);
      predictionDoc = existing;
    } else {
      const createOpts = session ? { session } : undefined;
      try {
        const [created] = await Prediction.create(
          [
            {
              user: userId,
              round: roundId,
              match: round.match,
              selectedBucket,
              pointsAwarded: 0,
              status: 'ACTIVE',
              submittedAt: now,
            },
          ],
          createOpts
        );
        predictionDoc = created;
      } catch (err) {
        if (err?.code === 11000) {
          throw new ApiError(
            'Duplicate prediction blocked for this round',
            HTTP_STATUS.CONFLICT
          );
        }
        throw err;
      }
    }

    // Keep User.totalPredictions accurate
    const userPredsQuery = Prediction.find({ user: userId });
    if (session && typeof userPredsQuery.session === 'function') {
      userPredsQuery.session(session);
    }
    const allUserPreds = await userPredsQuery;
    const stats = computeUserStatsFromPredictions(allUserPreds);

    const userQuery = User.findById(userId);
    if (session && typeof userQuery.session === 'function') {
      userQuery.session(session);
    }
    const user = await userQuery;
    if (user) {
      user.totalPredictions = stats.totalPredictions;
      await user.save(session ? { session } : undefined);
    }

    const bucketCounts = await buildBucketCountsForRound(roundId, session);

    await emitPredictionOutbox({
      matchId: round.match,
      eventType: WS_SERVER_EVENT_TYPES.PREDICTION_SUBMITTED,
      payload: buildPublicRoundPayload(guardedRound, { bucketCounts }),
      session,
    });

    return {
      isUpdate: Boolean(existing),
      prediction: predictionDoc,
      round: formatPredictionRoundResponse(guardedRound, { bucketCounts }),
    };
  });

  notifyOutboxCommitted();
  return result;
}

export async function getUserPredictionHistory(userId, { page = 1, limit = 20 } = {}) {
  const total = await Prediction.countDocuments({ user: userId });
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const skip = (page - 1) * limit;

  const predictions = await Prediction.find({ user: userId })
    .populate('round', 'overNumber question status actualRuns actualBucket targetTeamName')
    .populate('match', 'title shortTitle format status')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  return {
    predictions,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

export async function getUserPredictionStats(userId) {
  const [user, predictions] = await Promise.all([
    User.findById(userId),
    Prediction.find({ user: userId }),
  ]);

  if (!user) {
    throw new ApiError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  const computed = computeUserStatsFromPredictions(predictions);

  return {
    points: user.points ?? 0,
    totalPredictions: computed.totalPredictions,
    correctPredictions: computed.correctPredictions,
    settledPredictions: computed.settledPredictions,
    accuracyPercentage: computed.accuracyPercentage,
    currentStreak: computed.currentPredictionStreak,
    longestStreak: Math.max(
      computed.longestPredictionStreak,
      user.longestPredictionStreak ?? 0
    ),
  };
}

const BUCKET_ALIAS_MAP = Object.freeze({
  '0-5': '0_5',
  '0_5': '0_5',
  '6-10': '6_10',
  '6_10': '6_10',
  '11+': '11_PLUS',
  '11_plus': '11_PLUS',
  '11_PLUS': '11_PLUS',
});

export function normalizePredictionBucket(rawBucket) {
  const key = String(rawBucket || '').trim();
  const normalized =
    BUCKET_ALIAS_MAP[key] || BUCKET_ALIAS_MAP[key.toLowerCase()] || null;
  if (!normalized) {
    throw new ApiError(
      'bucket must be one of 0-5, 6-10, or 11+',
      HTTP_STATUS.BAD_REQUEST
    );
  }
  return normalized;
}

/**
 * Contract endpoint helper for POST /api/matches/:id/predictions
 * Supports { innings, over, bucket } where bucket is "0-5", "6-10", or "11+".
 */
export async function submitMatchOverPrediction({
  matchId,
  userId,
  inningsNumber = null,
  over,
  bucket,
}) {
  const resolvedId = await resolveMatchObjectId(matchId, 'matchId');
  const selectedBucket = normalizePredictionBucket(bucket);
  const targetOver = Number(over);
  if (!Number.isInteger(targetOver) || targetOver < 1) {
    throw new ApiError(
      'over must be a positive integer',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const match = await Match.findById(resolvedId);
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }
  if (match.status !== 'LIVE') {
    throw new ApiError(
      'Predictions are only accepted while a match is LIVE',
      HTTP_STATUS.CONFLICT
    );
  }

  let innings = null;
  if (inningsNumber !== undefined && inningsNumber !== null) {
    innings = await Innings.findOne({
      match: resolvedId,
      inningsNumber: Number(inningsNumber),
    });
  } else {
    innings =
      (await Innings.findOne({ match: resolvedId, inningsStatus: 'IN_PROGRESS' })) ||
      (await Innings.findOne({ match: resolvedId }).sort({ inningsNumber: -1 }));
  }

  if (!innings) {
    throw new ApiError(
      'Target innings not found for this match',
      HTTP_STATUS.NOT_FOUND
    );
  }

  const ensured = await ensurePredictionRoundInTransaction({
    match,
    innings,
    targetOverNumber: targetOver,
  });

  const round =
    ensured.round ||
    (await PredictionRound.findOne({
      match: matchId,
      innings: innings._id,
      overNumber: targetOver,
    }));

  if (!round) {
    throw new ApiError(
      `Over ${targetOver} has already started or cannot accept predictions`,
      HTTP_STATUS.CONFLICT
    );
  }

  return submitOrUpdatePrediction({
    roundId: String(round._id),
    userId,
    selectedBucket,
    isEdit: false,
  });
}

export { settleRoundInTransaction };
