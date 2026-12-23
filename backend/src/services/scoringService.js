import { WS_SERVER_EVENT_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Ball } from '../models/Ball.js';
import { Innings, formatOversFromLegalBalls, calculateRunRate } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { ScoringAudit } from '../models/ScoringAudit.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import {
  handleDeliveryPredictionLifecycle,
  isPredictionStoreAvailable,
} from './predictionService.js';
import { invalidateLeaderboardsAfterSettlement } from './leaderboardService.js';
import { scheduleBallCommentaryJob } from '../jobs/aiCommentary.job.js';
import { aiCacheService } from '../modules/ai/ai.cache.service.js';
import { reconcilePredictionAfterBallChange } from './predictionSettlementService.js';
import {
  buildDefaultCommentary,
  calculateInningsScorecard,
  toNumericOvers,
  validateAndComputeDelivery,
} from './scoringEngine.js';

const PLAYER_POPULATE_FIELDS = 'fullName shortName role team';
const TEAM_POPULATE_FIELDS = 'name shortName logo primaryColor country';

function buildInningsStateSnapshot(innings) {
  return {
    totalRuns: innings.totalRuns || 0,
    wickets: innings.wickets || 0,
    legalBalls: innings.legalBalls || 0,
    overs: formatOversFromLegalBalls(innings.legalBalls || 0),
    extras: innings.extras || 0,
    extrasBreakdown: {
      wides: innings.extrasBreakdown?.wides || 0,
      noBalls: innings.extrasBreakdown?.noBalls || 0,
      byes: innings.extrasBreakdown?.byes || 0,
      legByes: innings.extrasBreakdown?.legByes || 0,
      penalty: innings.extrasBreakdown?.penalty || 0,
    },
    currentStriker: innings.currentStriker ? String(innings.currentStriker) : null,
    currentNonStriker: innings.currentNonStriker
      ? String(innings.currentNonStriker)
      : null,
    currentBowler: innings.currentBowler ? String(innings.currentBowler) : null,
    lastSequenceNumber: innings.lastSequenceNumber || 0,
  };
}

function collectPlayerIdsFromBalls(balls = [], extraIds = []) {
  const ids = new Set();
  for (const id of extraIds) {
    if (id) ids.add(String(id));
  }
  for (const ball of balls) {
    if (ball.striker) ids.add(String(ball.striker));
    if (ball.nonStriker) ids.add(String(ball.nonStriker));
    if (ball.bowler) ids.add(String(ball.bowler));
    if (ball.dismissedPlayer) ids.add(String(ball.dismissedPlayer));
    if (ball.fielder) ids.add(String(ball.fielder));
    if (ball.nextStriker) ids.add(String(ball.nextStriker));
    if (ball.nextNonStriker) ids.add(String(ball.nextNonStriker));
  }
  return Array.from(ids);
}

async function loadPlayersMap(playerIds, session = null) {
  if (!playerIds.length) return {};
  const query = Player.find({ _id: { $in: playerIds } }).select(
    PLAYER_POPULATE_FIELDS
  );
  if (session) query.session(session);
  const docs = await query;
  const map = {};
  for (const doc of docs) {
    map[String(doc._id)] = doc;
  }
  return map;
}

function applyScorecardToInnings(innings, scorecard, fallbackBowlerId = null) {
  innings.totalRuns = scorecard.totalRuns;
  innings.wickets = scorecard.wickets;
  innings.legalBalls = scorecard.legalBalls;
  innings.extras = scorecard.extras;
  innings.extrasBreakdown = scorecard.extrasBreakdown;
  innings.partnershipRuns = scorecard.partnership.runs;
  innings.partnershipBalls = scorecard.partnership.balls;
  innings.fallOfWickets = scorecard.fallOfWickets.map((fow) => ({
    wicketNumber: fow.wicketNumber,
    score: fow.score,
    over: fow.over,
    legalBalls: fow.legalBalls,
    dismissedPlayer: fow.dismissedPlayer,
    dismissalType: fow.dismissalType,
    ball: fow.ball,
  }));
  innings.currentStriker = scorecard.currentCrease.striker?.playerId || null;
  innings.currentNonStriker =
    scorecard.currentCrease.nonStriker?.playerId || null;
  innings.currentBowler =
    scorecard.currentCrease.bowler?.playerId || fallbackBowlerId || null;
  innings.lastSequenceNumber = scorecard.lastSequenceNumber;
}

export async function submitDelivery({
  matchId,
  inningsId,
  payload,
  user,
  idempotencyKey,
}) {
  assertValidObjectId(matchId, 'matchId');
  assertValidObjectId(inningsId, 'inningsId');
  assertValidObjectId(payload.striker, 'striker');
  assertValidObjectId(payload.nonStriker, 'nonStriker');
  assertValidObjectId(payload.bowler, 'bowler');
  if (payload.dismissedPlayer) {
    assertValidObjectId(payload.dismissedPlayer, 'dismissedPlayer');
  }
  if (payload.fielder) {
    assertValidObjectId(payload.fielder, 'fielder');
  }

  const effectiveIdempotencyKey =
    (idempotencyKey && String(idempotencyKey).trim()) ||
    (payload.idempotencyKey && String(payload.idempotencyKey).trim()) ||
    null;

  const result = await runInTransaction(async (session) => {
    const match = await Match.findById(matchId).session(session);
    if (!match) {
      throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
    }
    if (match.status !== 'LIVE') {
      throw new ApiError(
        'Deliveries can only be scored when match status is LIVE',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const innings = await Innings.findById(inningsId).session(session);
    if (!innings) {
      throw new ApiError('Innings not found', HTTP_STATUS.NOT_FOUND);
    }
    if (String(innings.match) !== String(matchId)) {
      throw new ApiError(
        'Innings does not belong to the specified match',
        HTTP_STATUS.BAD_REQUEST
      );
    }
    if (innings.inningsStatus !== 'IN_PROGRESS') {
      throw new ApiError(
        'Deliveries can only be scored when inningsStatus is IN_PROGRESS',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    if (effectiveIdempotencyKey) {
      const existingBall = await Ball.findOne({
        match: matchId,
        idempotencyKey: effectiveIdempotencyKey,
      }).session(session);

      if (existingBall) {
        const activeBalls = await Ball.find({
          innings: inningsId,
          isUndone: { $ne: true },
        })
          .sort({ sequenceNumber: 1 })
          .session(session);

        const playersById = await loadPlayersMap(
          collectPlayerIdsFromBalls(activeBalls, [
            innings.currentStriker,
            innings.currentNonStriker,
            innings.currentBowler,
          ]),
          session
        );

        const scorecard = calculateInningsScorecard({
          innings,
          balls: activeBalls,
          playersById,
        });

        return {
          deduplicated: true,
          ball: existingBall,
          summary: buildInningsSummaryPayload(innings),
          scorecard,
        };
      }
    }

    if (innings.wickets >= 10) {
      throw new ApiError(
        'All 10 wickets have already fallen in this innings',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const requestedPlayerIds = Array.from(
      new Set(
        [
          payload.striker,
          payload.nonStriker,
          payload.bowler,
          payload.dismissedPlayer,
          payload.fielder,
        ].filter(Boolean)
      )
    );

    const requestPlayers = await Player.find({
      _id: { $in: requestedPlayerIds },
    }).session(session);

    const requestPlayersById = {};
    for (const player of requestPlayers) {
      requestPlayersById[String(player._id)] = player;
    }

    for (const reqId of requestedPlayerIds) {
      if (!requestPlayersById[String(reqId)]) {
        throw new ApiError(
          `Referenced player not found: ${reqId}`,
          HTTP_STATUS.NOT_FOUND
        );
      }
    }

    const battingTeamId = String(innings.battingTeam);
    const bowlingTeamId = String(innings.bowlingTeam);

    if (String(requestPlayersById[String(payload.striker)].team) !== battingTeamId) {
      throw new ApiError(
        'striker must belong to the batting team',
        HTTP_STATUS.BAD_REQUEST
      );
    }
    if (
      String(requestPlayersById[String(payload.nonStriker)].team) !== battingTeamId
    ) {
      throw new ApiError(
        'nonStriker must belong to the batting team',
        HTTP_STATUS.BAD_REQUEST
      );
    }
    if (String(requestPlayersById[String(payload.bowler)].team) !== bowlingTeamId) {
      throw new ApiError(
        'bowler must belong to the bowling team',
        HTTP_STATUS.BAD_REQUEST
      );
    }
    if (
      payload.fielder &&
      String(requestPlayersById[String(payload.fielder)].team) !== bowlingTeamId
    ) {
      throw new ApiError(
        'fielder must belong to the bowling team',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const evaluation = validateAndComputeDelivery(payload, innings.legalBalls);
    const previousState = buildInningsStateSnapshot(innings);

    const updatedMatch = await Match.findOneAndUpdate(
      { _id: matchId },
      {
        $inc: { nextSequenceNumber: 1 },
        ...(match.currentInnings === 0
          ? { $set: { currentInnings: innings.inningsNumber } }
          : {}),
      },
      { new: true, session }
    );

    const sequenceNumber = updatedMatch.nextSequenceNumber;
    const latestInningsBall = await Ball.findOne({ innings: inningsId })
      .sort({ inningsBallNumber: -1 })
      .session(session);
    const inningsBallNumber = (latestInningsBall?.inningsBallNumber || 0) + 1;

    const commentaryText =
      payload.commentary && payload.commentary.trim().length > 0
        ? payload.commentary.trim()
        : buildDefaultCommentary(
            {
              ...evaluation,
              striker: payload.striker,
              bowler: payload.bowler,
              fielder: payload.fielder,
            },
            requestPlayersById
          );

    const [createdBall] = await Ball.create(
      [
        {
          match: matchId,
          innings: inningsId,
          sequenceNumber,
          inningsBallNumber,
          overNumber: evaluation.overNumber,
          deliveryNumber: evaluation.deliveryNumber,
          striker: payload.striker,
          nonStriker: payload.nonStriker,
          bowler: payload.bowler,
          batterRuns: evaluation.batterRuns,
          extras: evaluation.extras,
          totalRuns: evaluation.totalRuns,
          extraType: evaluation.extraType,
          isLegalDelivery: evaluation.isLegalDelivery,
          isWicket: evaluation.isWicket,
          wicketType: evaluation.wicketType,
          dismissedPlayer: evaluation.dismissedPlayer,
          fielder: evaluation.fielder,
          commentary: commentaryText,
          nextStriker: evaluation.nextStriker,
          nextNonStriker: evaluation.nextNonStriker,
          idempotencyKey: effectiveIdempotencyKey,
          isUndone: false,
          createdBy: user.id,
        },
      ],
      { session }
    );

    const activeBalls = await Ball.find({
      innings: inningsId,
      isUndone: { $ne: true },
    })
      .sort({ sequenceNumber: 1 })
      .session(session);

    const allPlayersById = await loadPlayersMap(
      collectPlayerIdsFromBalls(activeBalls, requestedPlayerIds),
      session
    );

    const scorecard = calculateInningsScorecard({
      innings,
      balls: activeBalls,
      playersById: allPlayersById,
    });

    applyScorecardToInnings(innings, scorecard, payload.bowler);
    await innings.save({ session });

    const newState = buildInningsStateSnapshot(innings);

    await ScoringAudit.create(
      [
        {
          match: matchId,
          innings: inningsId,
          ball: createdBall._id,
          sequenceNumber,
          actionType: 'BALL_RECORDED',
          previousState,
          newState,
          performedBy: user.id,
          reason: commentaryText,
          timestamp: new Date(),
        },
      ],
      { session }
    );

    const summaryPayload = buildInningsSummaryPayload(innings);
    const createdBallPlain =
      typeof createdBall.toObject === 'function'
        ? createdBall.toObject()
        : { ...createdBall };

    const compactPlayer = (id) => {
      const p = id
        ? allPlayersById[String(id)] || requestPlayersById[String(id)]
        : null;
      return p
        ? { _id: String(p._id), fullName: p.fullName, shortName: p.shortName }
        : null;
    };

    const enrichedBall = {
      ...createdBallPlain,
      striker: compactPlayer(payload.striker) || createdBallPlain.striker,
      nonStriker: compactPlayer(payload.nonStriker) || createdBallPlain.nonStriker,
      bowler: compactPlayer(payload.bowler) || createdBallPlain.bowler,
    };

    await enqueueOutboxEvent({
      matchId,
      sequenceNumber,
      eventType: WS_SERVER_EVENT_TYPES.BALL_RECORDED,
      payload: {
        inningsId: String(inningsId),
        ball: enrichedBall,
        summary: summaryPayload,
        scorecard,
      },
      session,
    });

    await handleDeliveryPredictionLifecycle({
      match: updatedMatch,
      innings,
      ballOverIndex: evaluation.overNumber,
      overCompleted: evaluation.overCompleted,
      session,
    });

    return {
      deduplicated: false,
      ball: createdBall,
      summary: summaryPayload,
      scorecard,
    };
  });

  if (!result.deduplicated) {
    invalidateLeaderboardsAfterSettlement({ matchId });
    aiCacheService.invalidateMatch(matchId);
    notifyOutboxCommitted();
    scheduleBallCommentaryJob({
      matchId,
      inningsId,
      ballId: result.ball?._id,
      sequenceNumber: result.ball?.sequenceNumber,
    });
  }

  return result;
}

export async function undoLastDelivery({ matchId, inningsId, reason, user }) {
  assertValidObjectId(matchId, 'matchId');
  assertValidObjectId(inningsId, 'inningsId');

  const result = await runInTransaction(async (session) => {
    const match = await Match.findById(matchId).session(session);
    if (!match) {
      throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
    }
    if (match.status !== 'LIVE') {
      throw new ApiError(
        'Cannot undo deliveries when match is not LIVE',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const innings = await Innings.findById(inningsId).session(session);
    if (!innings) {
      throw new ApiError('Innings not found', HTTP_STATUS.NOT_FOUND);
    }
    if (String(innings.match) !== String(matchId)) {
      throw new ApiError(
        'Innings does not belong to the specified match',
        HTTP_STATUS.BAD_REQUEST
      );
    }
    if (innings.inningsStatus !== 'IN_PROGRESS') {
      throw new ApiError(
        'Cannot undo deliveries unless inningsStatus is IN_PROGRESS',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const targetBall = await Ball.findOne({
      innings: inningsId,
      isUndone: { $ne: true },
    })
      .sort({ sequenceNumber: -1 })
      .session(session);

    if (!targetBall) {
      throw new ApiError(
        'No active deliveries available to undo in this innings',
        HTTP_STATUS.NOT_FOUND
      );
    }

    const laterDependentBall = await Ball.findOne({
      match: matchId,
      isUndone: { $ne: true },
      sequenceNumber: { $gt: targetBall.sequenceNumber },
    }).session(session);

    if (laterDependentBall) {
      throw new ApiError(
        'Cannot undo delivery because later match events depend on it',
        HTTP_STATUS.CONFLICT
      );
    }

    const previousState = buildInningsStateSnapshot(innings);

    targetBall.isUndone = true;
    targetBall.undoneAt = new Date();
    targetBall.undoneBy = user.id;
    targetBall.undoReason = reason;
    await targetBall.save({ session });

    const updatedMatch = await Match.findOneAndUpdate(
      { _id: matchId },
      { $inc: { nextSequenceNumber: 1 } },
      { new: true, session }
    );
    const auditSequenceNumber = updatedMatch.nextSequenceNumber;

    const remainingBalls = await Ball.find({
      innings: inningsId,
      isUndone: { $ne: true },
    })
      .sort({ sequenceNumber: 1 })
      .session(session);

    const playersById = await loadPlayersMap(
      collectPlayerIdsFromBalls(remainingBalls),
      session
    );

    const scorecard = calculateInningsScorecard({
      innings: {
        ...innings.toObject(),
        currentStriker: null,
        currentNonStriker: null,
        currentBowler: null,
      },
      balls: remainingBalls,
      playersById,
    });

    applyScorecardToInnings(innings, scorecard, null);
    await innings.save({ session });

    const newState = buildInningsStateSnapshot(innings);

    const [auditEntry] = await ScoringAudit.create(
      [
        {
          match: matchId,
          innings: inningsId,
          ball: targetBall._id,
          sequenceNumber: auditSequenceNumber,
          actionType: 'BALL_UNDONE',
          previousState,
          newState,
          performedBy: user.id,
          reason,
          timestamp: new Date(),
        },
      ],
      { session }
    );

    const summaryPayload = buildInningsSummaryPayload(innings);

    await enqueueOutboxEvent({
      matchId,
      sequenceNumber: auditSequenceNumber,
      eventType: WS_SERVER_EVENT_TYPES.BALL_UNDONE,
      payload: {
        inningsId: String(inningsId),
        undoneBallId: String(targetBall._id),
        undoneSequenceNumber: targetBall.sequenceNumber,
        reason,
        summary: summaryPayload,
        scorecard,
      },
      session,
    });

    if (isPredictionStoreAvailable()) {
      await reconcilePredictionAfterBallChange({
        matchId,
        inningsId,
        affectedBallOverIndex: targetBall.overNumber,
        reason,
        session,
      });
    }

    return {
      undoneBall: targetBall,
      audit: auditEntry,
      summary: summaryPayload,
      scorecard,
    };
  });

  invalidateLeaderboardsAfterSettlement({ matchId });
  aiCacheService.invalidateMatch(matchId);
  notifyOutboxCommitted();
  return result;
}

function buildInningsSummaryPayload(innings) {
  return {
    _id: innings._id,
    match: innings.match,
    inningsNumber: innings.inningsNumber,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    totalRuns: innings.totalRuns || 0,
    wickets: innings.wickets || 0,
    legalBalls: innings.legalBalls || 0,
    overs: formatOversFromLegalBalls(innings.legalBalls || 0),
    oversDecimal: toNumericOvers(innings.legalBalls || 0),
    runRate: calculateRunRate(innings.totalRuns || 0, innings.legalBalls || 0),
    extras: innings.extras || 0,
    extrasBreakdown: {
      wides: innings.extrasBreakdown?.wides || 0,
      noBalls: innings.extrasBreakdown?.noBalls || 0,
      byes: innings.extrasBreakdown?.byes || 0,
      legByes: innings.extrasBreakdown?.legByes || 0,
      penalty: innings.extrasBreakdown?.penalty || 0,
    },
    partnership: {
      runs: innings.partnershipRuns || 0,
      balls: innings.partnershipBalls || 0,
    },
    currentStriker: innings.currentStriker || null,
    currentNonStriker: innings.currentNonStriker || null,
    currentBowler: innings.currentBowler || null,
    lastSequenceNumber: innings.lastSequenceNumber || 0,
    inningsStatus: innings.inningsStatus,
  };
}

async function verifyMatchAndInnings(matchId, inningsId) {
  assertValidObjectId(matchId, 'matchId');
  assertValidObjectId(inningsId, 'inningsId');

  const [match, innings] = await Promise.all([
    Match.findById(matchId)
      .populate('teamA', TEAM_POPULATE_FIELDS)
      .populate('teamB', TEAM_POPULATE_FIELDS),
    Innings.findById(inningsId)
      .populate('battingTeam', TEAM_POPULATE_FIELDS)
      .populate('bowlingTeam', TEAM_POPULATE_FIELDS)
      .populate('currentStriker', PLAYER_POPULATE_FIELDS)
      .populate('currentNonStriker', PLAYER_POPULATE_FIELDS)
      .populate('currentBowler', PLAYER_POPULATE_FIELDS),
  ]);

  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }
  if (!innings) {
    throw new ApiError('Innings not found', HTTP_STATUS.NOT_FOUND);
  }
  if (String(innings.match) !== String(matchId)) {
    throw new ApiError(
      'Innings does not belong to the specified match',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  return { match, innings };
}

export async function listInningsBalls({ matchId, inningsId, query }) {
  await verifyMatchAndInnings(matchId, inningsId);

  const page = Number(query?.page) || 1;
  const limit = Number(query?.limit) || 24;
  const order = query?.order === 'asc' ? 1 : -1;
  const filter = {
    match: matchId,
    innings: inningsId,
    ...(query?.includeUndone ? {} : { isUndone: { $ne: true } }),
  };

  const total = await Ball.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const skip = (page - 1) * limit;

  const balls = await Ball.find(filter)
    .populate('striker', PLAYER_POPULATE_FIELDS)
    .populate('nonStriker', PLAYER_POPULATE_FIELDS)
    .populate('bowler', PLAYER_POPULATE_FIELDS)
    .populate('dismissedPlayer', PLAYER_POPULATE_FIELDS)
    .populate('fielder', PLAYER_POPULATE_FIELDS)
    .sort({ sequenceNumber: order })
    .skip(skip)
    .limit(limit);

  return {
    balls,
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

export async function getInningsScorecard({ matchId, inningsId }) {
  const { match, innings } = await verifyMatchAndInnings(matchId, inningsId);

  const activeBalls = await Ball.find({
    match: matchId,
    innings: inningsId,
    isUndone: { $ne: true },
  }).sort({ sequenceNumber: 1 });

  const playersById = await loadPlayersMap(
    collectPlayerIdsFromBalls(activeBalls, [
      innings.currentStriker?._id || innings.currentStriker,
      innings.currentNonStriker?._id || innings.currentNonStriker,
      innings.currentBowler?._id || innings.currentBowler,
    ])
  );

  const scorecard = calculateInningsScorecard({
    innings,
    balls: activeBalls,
    playersById,
  });

  return {
    match,
    innings: buildInningsSummaryPayload(innings),
    scorecard,
  };
}

export async function getInningsSummary({ matchId, inningsId }) {
  const { match, innings } = await verifyMatchAndInnings(matchId, inningsId);
  return {
    match,
    summary: buildInningsSummaryPayload(innings),
  };
}
