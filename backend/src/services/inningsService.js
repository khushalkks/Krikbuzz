import { WS_SERVER_EVENT_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  Innings,
  calculateRunRate,
  formatOversFromLegalBalls,
} from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import {
  ensurePredictionRoundInTransaction,
  isPredictionStoreAvailable,
} from './predictionService.js';
import { cancelIncompleteRounds } from './predictionSettlementService.js';

function formatInnings(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...obj,
    overs: formatOversFromLegalBalls(obj.legalBalls),
    runRate: calculateRunRate(obj.totalRuns, obj.legalBalls),
  };
}

export async function listInningsByMatch(matchId) {
  assertValidObjectId(matchId, 'matchId');
  const match = await Match.findById(matchId);
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const inningsDocs = await Innings.find({ match: matchId })
    .populate('battingTeam', 'name shortName country logo primaryColor')
    .populate('bowlingTeam', 'name shortName country logo primaryColor')
    .sort({ inningsNumber: 1 });

  return inningsDocs.map(formatInnings);
}

export async function createInnings(matchId, payload) {
  assertValidObjectId(matchId, 'matchId');
  const match = await Match.findById(matchId);
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const matchTeamIds = [String(match.teamA), String(match.teamB)];
  if (
    !matchTeamIds.includes(String(payload.battingTeam)) ||
    !matchTeamIds.includes(String(payload.bowlingTeam))
  ) {
    throw new ApiError(
      'battingTeam and bowlingTeam must belong to the match',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  if (String(payload.battingTeam) === String(payload.bowlingTeam)) {
    throw new ApiError(
      'battingTeam and bowlingTeam must be different',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const duplicate = await Innings.findOne({
    match: matchId,
    inningsNumber: payload.inningsNumber,
  });
  if (duplicate) {
    throw new ApiError(
      `Innings ${payload.inningsNumber} already exists for this match`,
      HTTP_STATUS.CONFLICT
    );
  }

  let emittedLifecycleEvent = false;
  const created = await runInTransaction(async (session) => {
    const createOpts = session ? { session } : {};
    const [doc] = await Innings.create(
      [
        {
          match: matchId,
          inningsNumber: payload.inningsNumber,
          battingTeam: payload.battingTeam,
          bowlingTeam: payload.bowlingTeam,
          totalRuns: payload.totalRuns ?? 0,
          wickets: payload.wickets ?? 0,
          legalBalls: payload.legalBalls ?? 0,
          extras: payload.extras ?? 0,
          inningsStatus: payload.inningsStatus || 'NOT_STARTED',
        },
      ],
      createOpts
    );

    if (
      payload.inningsStatus === 'IN_PROGRESS' ||
      match.currentInnings < payload.inningsNumber
    ) {
      match.currentInnings = payload.inningsNumber;
    }

    if (payload.inningsStatus === 'IN_PROGRESS') {
      match.nextSequenceNumber = (Number(match.nextSequenceNumber) || 0) + 1;
      await match.save(createOpts);
      await enqueueOutboxEvent({
        matchId,
        sequenceNumber: match.nextSequenceNumber,
        eventType: WS_SERVER_EVENT_TYPES.INNINGS_STARTED,
        payload: {
          innings: formatInnings(doc),
        },
        session,
      });
      if (isPredictionStoreAvailable()) {
        await ensurePredictionRoundInTransaction({
          match,
          innings: doc,
          targetOverNumber: Math.floor((doc.legalBalls || 0) / 6) + 1,
          session,
        });
      }
      emittedLifecycleEvent = true;
    } else if (match.isModified?.('currentInnings') || match.currentInnings === payload.inningsNumber) {
      await match.save(createOpts);
    }

    return doc;
  });

  if (emittedLifecycleEvent) {
    notifyOutboxCommitted();
  }

  const populated = await Innings.findById(created._id)
    .populate('battingTeam', 'name shortName country logo primaryColor')
    .populate('bowlingTeam', 'name shortName country logo primaryColor');

  return formatInnings(populated || created);
}

export async function updateInnings(inningsId, payload) {
  assertValidObjectId(inningsId, 'inningsId');
  const innings = await Innings.findById(inningsId);
  if (!innings) {
    throw new ApiError('Innings not found', HTTP_STATUS.NOT_FOUND);
  }

  const previousStatus = innings.inningsStatus;
  let emittedLifecycleEvent = false;
  let statusTransitioned = false;

  await runInTransaction(async (session) => {
    const saveOpts = session ? { session } : {};

    for (const key of [
      'totalRuns',
      'wickets',
      'legalBalls',
      'extras',
      'inningsStatus',
    ]) {
      if (payload[key] !== undefined) {
        innings[key] = payload[key];
      }
    }

    await innings.save(saveOpts);

    statusTransitioned =
      Boolean(payload.inningsStatus) && payload.inningsStatus !== previousStatus;

    let outboxType = null;
    if (statusTransitioned && payload.inningsStatus === 'IN_PROGRESS') {
      outboxType = WS_SERVER_EVENT_TYPES.INNINGS_STARTED;
    } else if (
      statusTransitioned &&
      ['COMPLETED', 'DECLARED'].includes(payload.inningsStatus)
    ) {
      outboxType = WS_SERVER_EVENT_TYPES.INNINGS_COMPLETED;
    } else if (
      ['totalRuns', 'wickets', 'legalBalls', 'extras'].some(
        (k) => payload[k] !== undefined
      )
    ) {
      outboxType = WS_SERVER_EVENT_TYPES.SCORE_UPDATED;
    }

    if (outboxType) {
      const updatedMatch = await Match.findOneAndUpdate(
        { _id: innings.match },
        {
          $inc: { nextSequenceNumber: 1 },
          ...(payload.inningsStatus === 'IN_PROGRESS'
            ? { $set: { currentInnings: innings.inningsNumber } }
            : {}),
        },
        { new: true, ...(session ? { session } : {}) }
      );
      if (updatedMatch) {
        await enqueueOutboxEvent({
          matchId: innings.match,
          sequenceNumber: updatedMatch.nextSequenceNumber,
          eventType: outboxType,
          payload: {
            innings: formatInnings(innings),
          },
          session,
        });
        if (isPredictionStoreAvailable()) {
          if (
            statusTransitioned &&
            ['COMPLETED', 'DECLARED'].includes(payload.inningsStatus)
          ) {
            await cancelIncompleteRounds({
              matchId: innings.match,
              inningsId: innings._id,
              reason: `Innings ${innings.inningsNumber} ended (${payload.inningsStatus})`,
              session,
            });
          } else if (
            statusTransitioned &&
            payload.inningsStatus === 'IN_PROGRESS'
          ) {
            await ensurePredictionRoundInTransaction({
              match: updatedMatch,
              innings,
              targetOverNumber: Math.floor((innings.legalBalls || 0) / 6) + 1,
              session,
            });
          }
        }
        emittedLifecycleEvent = true;
      }
    } else if (payload.inningsStatus === 'IN_PROGRESS') {
      await Match.updateOne(
        { _id: innings.match },
        { $set: { currentInnings: innings.inningsNumber } },
        saveOpts
      );
    }
  });

  if (emittedLifecycleEvent) {
    notifyOutboxCommitted();
  }

  if (
    statusTransitioned &&
    ['COMPLETED', 'DECLARED'].includes(payload.inningsStatus)
  ) {
    Promise.resolve()
      .then(() => import('../modules/ai/ai.analysis.service.js'))
      .then(({ generateMatchSummary }) =>
        generateMatchSummary({
          matchId: String(innings.match),
          summaryType: 'INNINGS_BREAK',
        })
      )
      .catch(() => {});
  }

  const updated = await Innings.findById(innings._id)
    .populate('battingTeam', 'name shortName country logo primaryColor')
    .populate('bowlingTeam', 'name shortName country logo primaryColor');

  return formatInnings(updated || innings);
}
