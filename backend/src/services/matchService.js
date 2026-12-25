import { ALLOWED_MATCH_TRANSITIONS, WS_SERVER_EVENT_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Ball } from '../models/Ball.js';
import {
  Innings,
  calculateRunRate,
  formatOversFromLegalBalls,
} from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Team } from '../models/Team.js';
import { ApiError } from '../utils/ApiError.js';
import { resolveMatchObjectId } from '../utils/matchResolver.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { runInTransaction } from '../utils/transaction.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { isPredictionStoreAvailable } from './predictionService.js';
import { cancelIncompleteRounds } from './predictionSettlementService.js';

const TEAM_POPULATE_FIELDS = 'name shortName country logo primaryColor homeGround';

function formatInningsSummary(inningsDoc) {
  const obj =
    typeof inningsDoc.toObject === 'function'
      ? inningsDoc.toObject()
      : { ...inningsDoc };
  return {
    ...obj,
    overs: formatOversFromLegalBalls(obj.legalBalls),
    runRate: calculateRunRate(obj.totalRuns, obj.legalBalls),
  };
}

async function attachInningsSummaries(matches) {
  if (!Array.isArray(matches) || matches.length === 0) {
    return [];
  }

  const matchIds = matches.map((m) => m._id);
  const inningsList = await Innings.find({ match: { $in: matchIds } })
    .populate('battingTeam', 'name shortName')
    .populate('bowlingTeam', 'name shortName')
    .sort({ inningsNumber: 1 });

  const inningsByMatch = new Map();
  for (const inn of inningsList) {
    const key = String(inn.match);
    if (!inningsByMatch.has(key)) {
      inningsByMatch.set(key, []);
    }
    inningsByMatch.get(key).push(formatInningsSummary(inn));
  }

  return matches.map((m) => {
    const obj = typeof m.toObject === 'function' ? m.toObject() : { ...m };
    return {
      ...obj,
      id: obj.externalSource === 'demo' && obj.externalId === 'demo' ? 'demo' : String(obj._id),
      inningsSummary: inningsByMatch.get(String(m._id)) || [],
    };
  });
}

export async function listMatches(query = {}) {
  const {
    status,
    format,
    team,
    date,
    page = 1,
    limit = 10,
    sort = 'startTime',
  } = query;

  const filter = {};
  if (status) filter.status = status;
  if (format) filter.format = format;
  if (team) {
    assertValidObjectId(team, 'team');
    filter.$or = [{ teamA: team }, { teamB: team }];
  }
  if (date) {
    const startOfDay = new Date(`${date}T00:00:00.000Z`);
    const endOfDay = new Date(`${date}T23:59:59.999Z`);
    filter.startTime = { $gte: startOfDay, $lte: endOfDay };
  }

  const skip = (page - 1) * limit;

  const [rawMatches, total] = await Promise.all([
    Match.find(filter)
      .populate('teamA', TEAM_POPULATE_FIELDS)
      .populate('teamB', TEAM_POPULATE_FIELDS)
      .populate('tossWinner', 'name shortName')
      .populate('winner', 'name shortName')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Match.countDocuments(filter),
  ]);

  const matches = await attachInningsSummaries(rawMatches);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    matches,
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

export async function getLiveMatches() {
  const rawMatches = await Match.find({ status: 'LIVE' })
    .populate('teamA', TEAM_POPULATE_FIELDS)
    .populate('teamB', TEAM_POPULATE_FIELDS)
    .populate('tossWinner', 'name shortName')
    .populate('winner', 'name shortName')
    .sort({ isDemo: 1, startTime: -1 });

  return attachInningsSummaries(rawMatches);
}

export async function getUpcomingMatches() {
  const rawMatches = await Match.find({ status: 'UPCOMING' })
    .populate('teamA', TEAM_POPULATE_FIELDS)
    .populate('teamB', TEAM_POPULATE_FIELDS)
    .sort({ isDemo: 1, startTime: 1 });

  return attachInningsSummaries(rawMatches);
}

export async function getMatchById(matchId) {
  const resolvedId = await resolveMatchObjectId(matchId, 'matchId');
  const match = await Match.findById(resolvedId)
    .populate('teamA', TEAM_POPULATE_FIELDS)
    .populate('teamB', TEAM_POPULATE_FIELDS)
    .populate('tossWinner', 'name shortName')
    .populate('winner', 'name shortName');

  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const [enriched] = await attachInningsSummaries([match]);
  return enriched;
}

export async function getMatchScorecard(matchId) {
  const resolvedId = await resolveMatchObjectId(matchId, 'matchId');
  const match = await Match.findById(resolvedId)
    .populate('teamA', TEAM_POPULATE_FIELDS)
    .populate('teamB', TEAM_POPULATE_FIELDS)
    .populate('tossWinner', 'name shortName')
    .populate('winner', 'name shortName');

  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const inningsDocs = await Innings.find({ match: resolvedId })
    .populate('battingTeam', TEAM_POPULATE_FIELDS)
    .populate('bowlingTeam', TEAM_POPULATE_FIELDS)
    .sort({ inningsNumber: 1 });

  return {
    match,
    innings: inningsDocs.map(formatInningsSummary),
  };
}

export async function getMatchBallsSince(matchId, { since = null, limit = 200 } = {}) {
  const resolvedId = await resolveMatchObjectId(matchId, 'matchId');
  const match = await Match.findById(resolvedId).select('_id nextSequenceNumber');
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  const filter = {
    match: resolvedId,
    isUndone: { $ne: true },
  };
  if (since !== null && since !== undefined && since !== '') {
    const sinceNum = Number(since);
    if (!Number.isInteger(sinceNum) || sinceNum < 0) {
      throw new ApiError(
        'since must be a non-negative integer sequence number',
        HTTP_STATUS.BAD_REQUEST
      );
    }
    filter.sequenceNumber = { $gt: sinceNum };
  }

  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
  const rawBalls = await Ball.find(filter)
    .populate('striker', 'fullName shortName')
    .populate('nonStriker', 'fullName shortName')
    .populate('bowler', 'fullName shortName')
    .sort({ sequenceNumber: 1 })
    .limit(safeLimit);

  const balls = rawBalls.map((b) => {
    const obj = typeof b.toObject === 'function' ? b.toObject() : { ...b };
    return {
      ...obj,
      seq: obj.sequenceNumber,
    };
  });

  return {
    matchId: String(matchId),
    resolvedMatchId: resolvedId,
    latestSequence: Number(match.nextSequenceNumber) || 0,
    count: balls.length,
    balls,
  };
}

export async function createMatch(payload) {
  assertValidObjectId(payload.teamA, 'teamA');
  assertValidObjectId(payload.teamB, 'teamB');

  if (payload.teamA === payload.teamB) {
    throw new ApiError(
      'A team cannot play against itself',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const teams = await Team.find({
    _id: { $in: [payload.teamA, payload.teamB] },
  });
  if (teams.length !== 2) {
    throw new ApiError(
      'One or both referenced teams do not exist',
      HTTP_STATUS.NOT_FOUND
    );
  }

  if (
    payload.tossWinner &&
    payload.tossWinner !== payload.teamA &&
    payload.tossWinner !== payload.teamB
  ) {
    throw new ApiError(
      'tossWinner must belong to the match teams',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  if (
    payload.winner &&
    payload.winner !== payload.teamA &&
    payload.winner !== payload.teamB
  ) {
    throw new ApiError(
      'winner must belong to the match teams',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const created = await Match.create({
    title: payload.title,
    shortTitle: payload.shortTitle,
    format: payload.format,
    teamA: payload.teamA,
    teamB: payload.teamB,
    venue: payload.venue,
    city: payload.city || '',
    country: payload.country || '',
    startTime: payload.startTime,
    status: payload.status || 'UPCOMING',
    tossWinner: payload.tossWinner || null,
    tossDecision: payload.tossDecision || null,
    winner: payload.winner || null,
    tournament: payload.tournament || null,
    resultDescription: payload.resultDescription || '',
    currentInnings: payload.currentInnings ?? 0,
    isDemo: Boolean(payload.isDemo),
  });

  return getMatchById(created._id);
}

export async function updateMatch(matchId, payload) {
  assertValidObjectId(matchId, 'matchId');
  const match = await Match.findById(matchId);
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  if (payload.status) {
    const allowedNext = ALLOWED_MATCH_TRANSITIONS[match.status] || [];
    if (!allowedNext.includes(payload.status)) {
      throw new ApiError(
        `Invalid match status transition from ${match.status} to ${payload.status}`,
        HTTP_STATUS.BAD_REQUEST
      );
    }
  }

  const teamIds = [String(match.teamA), String(match.teamB)];
  if (payload.tossWinner && !teamIds.includes(String(payload.tossWinner))) {
    throw new ApiError(
      'tossWinner must belong to the match teams',
      HTTP_STATUS.BAD_REQUEST
    );
  }
  if (payload.winner && !teamIds.includes(String(payload.winner))) {
    throw new ApiError(
      'winner must belong to the match teams',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const previousStatus = match.status;

  for (const key of [
    'title',
    'shortTitle',
    'format',
    'venue',
    'city',
    'country',
    'startTime',
    'status',
    'tossWinner',
    'tossDecision',
    'winner',
    'tournament',
    'resultDescription',
    'currentInnings',
  ]) {
    if (payload[key] !== undefined) {
      match[key] = payload[key];
    }
  }

  const statusChanged =
    Boolean(payload.status) && payload.status !== previousStatus;

  if (!statusChanged) {
    await match.save();
    return getMatchById(match._id);
  }

  await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    match.nextSequenceNumber = (Number(match.nextSequenceNumber) || 0) + 1;
    await match.save(opts);

    await enqueueOutboxEvent({
      matchId: match._id,
      sequenceNumber: match.nextSequenceNumber,
      eventType: WS_SERVER_EVENT_TYPES.MATCH_STATUS_CHANGED,
      payload: {
        previousStatus,
        status: match.status,
        resultDescription: match.resultDescription || '',
        winner: match.winner ? String(match.winner) : null,
      },
      session,
    });

    if (
      isPredictionStoreAvailable() &&
      ['COMPLETED', 'ABANDONED'].includes(match.status)
    ) {
      await cancelIncompleteRounds({
        matchId: match._id,
        reason: `Match status transitioned to ${match.status}`,
        session,
      });
    }
  });

  notifyOutboxCommitted();
  return getMatchById(match._id);
}

export async function deleteMatch(matchId) {
  assertValidObjectId(matchId, 'matchId');
  const match = await Match.findById(matchId);
  if (!match) {
    throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND);
  }

  await runInTransaction(async (session) => {
    const options = session ? { session } : {};
    await Innings.deleteMany({ match: matchId }, options);
    await Match.deleteOne({ _id: matchId }, options);
  });

  return { id: String(match._id), deleted: true };
}
