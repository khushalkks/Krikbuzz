import { WS_SERVER_EVENT_TYPES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Match } from '../models/Match.js';
import { Team } from '../models/Team.js';
import { Tournament } from '../models/Tournament.js';
import { ApiError } from '../utils/ApiError.js';
import { leaderboardCache } from '../utils/leaderboardCache.js';
import { assertValidObjectId } from '../utils/objectId.js';
import { enqueueOutboxEvent } from '../utils/outboxHelper.js';
import { notifyOutboxCommitted } from '../websocket/outboxPublisher.js';
import { evaluateAchievementsForUsers } from './achievementService.js';
import { getTournamentLeaderboard } from './leaderboardService.js';

export async function listTournaments({ status } = {}) {
  const filter = {};
  if (status) filter.status = status;
  return Tournament.find(filter)
    .populate('teams', 'name shortName')
    .sort({ startDate: -1 });
}

export async function getTournamentById(tournamentId) {
  assertValidObjectId(tournamentId, 'tournamentId');
  const tournament = await Tournament.findById(tournamentId).populate(
    'teams',
    'name shortName'
  );
  if (!tournament) {
    throw new ApiError('Tournament not found', HTTP_STATUS.NOT_FOUND);
  }
  return tournament;
}

export async function createTournament(payload) {
  if (payload.teams?.length) {
    for (const tId of payload.teams) {
      assertValidObjectId(tId, 'team');
    }
    const found = await Team.find({ _id: { $in: payload.teams } });
    if (found.length !== payload.teams.length) {
      throw new ApiError(
        'One or more referenced teams do not exist',
        HTTP_STATUS.NOT_FOUND
      );
    }
  }

  const dup = await Tournament.findOne({
    shortName: payload.shortName.toUpperCase(),
  });
  if (dup) {
    throw new ApiError(
      `Tournament with shortName ${payload.shortName} already exists`,
      HTTP_STATUS.CONFLICT
    );
  }

  const created = await Tournament.create({
    ...payload,
    shortName: payload.shortName.toUpperCase(),
  });

  leaderboardCache.invalidateByPrefix('tournament:');
  return getTournamentById(created._id);
}

export async function updateTournament(tournamentId, payload) {
  assertValidObjectId(tournamentId, 'tournamentId');
  const tournament = await Tournament.findById(tournamentId);
  if (!tournament) {
    throw new ApiError('Tournament not found', HTTP_STATUS.NOT_FOUND);
  }

  const previousStatus = tournament.status;
  for (const key of [
    'name',
    'shortName',
    'description',
    'season',
    'startDate',
    'endDate',
    'status',
    'teams',
  ]) {
    if (payload[key] !== undefined) {
      tournament[key] =
        key === 'shortName'
          ? String(payload[key]).toUpperCase()
          : payload[key];
    }
  }

  await tournament.save();
  leaderboardCache.invalidateByPrefix(`tournament:${tournamentId}`);

  // When a tournament officially completes, evaluate TOURNAMENT_CHAMPION on #1 rank holder(s)
  if (tournament.status === 'COMPLETED' && previousStatus !== 'COMPLETED') {
    const board = await getTournamentLeaderboard(tournamentId, {
      page: 1,
      limit: 10,
    });
    const champions = board.entries.filter((e) => e.rank === 1);
    if (champions.length > 0) {
      const tRanks = new Map(champions.map((c) => [c.userId, 1]));
      const tournamentMatches = await Match.find({
        tournament: tournamentId,
      }).select('_id');
      const anchorMatchId = tournamentMatches[0]?._id || null;

      await evaluateAchievementsForUsers({
        userIds: champions.map((c) => c.userId),
        tournamentRanksByUserId: tRanks,
        tournamentCompleted: true,
        tournamentId,
        matchId: anchorMatchId,
      });

      if (anchorMatchId) {
        const updatedMatch = await Match.findOneAndUpdate(
          { _id: anchorMatchId },
          { $inc: { nextSequenceNumber: 1 } },
          { new: true }
        );
        if (updatedMatch) {
          await enqueueOutboxEvent({
            matchId: anchorMatchId,
            sequenceNumber: updatedMatch.nextSequenceNumber,
            eventType: WS_SERVER_EVENT_TYPES.TOURNAMENT_LEADERBOARD_UPDATED,
            payload: {
              tournamentId: String(tournamentId),
              status: tournament.status,
              podium: board.podium,
            },
          });
          notifyOutboxCommitted();
        }
      }
    }
  }

  return getTournamentById(tournament._id);
}
