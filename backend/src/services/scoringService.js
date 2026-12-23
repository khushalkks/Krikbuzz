import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Ball } from '../models/Ball.js';
import { Innings, formatOversFromLegalBalls, calculateRunRate } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { ScoringAudit } from '../models/ScoringAudit.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { runInTransaction } from '../utils/transaction.js';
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

  return runInTransaction(async (session) => {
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

    return null;
  });
}
