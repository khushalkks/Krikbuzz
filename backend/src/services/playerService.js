import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { Team } from '../models/Team.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listPlayersByTeam(teamId) {
  assertValidObjectId(teamId, 'teamId');
  const team = await Team.findById(teamId);
  if (!team) {
    throw new ApiError('Team not found', HTTP_STATUS.NOT_FOUND);
  }

  const players = await Player.find({ team: teamId })
    .populate('team', 'name shortName country primaryColor logo')
    .sort({ fullName: 1 });

  return { team, players };
}

export async function getPlayerById(playerId) {
  assertValidObjectId(playerId, 'playerId');
  const player = await Player.findById(playerId).populate(
    'team',
    'name shortName country primaryColor logo'
  );
  if (!player) {
    throw new ApiError('Player not found', HTTP_STATUS.NOT_FOUND);
  }
  return player;
}

export async function createPlayer(payload) {
  assertValidObjectId(payload.team, 'team');
  const team = await Team.findById(payload.team);
  if (!team) {
    throw new ApiError('Referenced team not found', HTTP_STATUS.NOT_FOUND);
  }

  const duplicate = await Player.findOne({
    team: payload.team,
    fullName: new RegExp(`^${escapeRegex(payload.fullName)}$`, 'i'),
  });
  if (duplicate) {
    throw new ApiError(
      'Player already exists in this team',
      HTTP_STATUS.CONFLICT
    );
  }

  const player = await Player.create({
    fullName: payload.fullName,
    shortName: payload.shortName,
    team: payload.team,
    role: payload.role,
    battingStyle: payload.battingStyle || '',
    bowlingStyle: payload.bowlingStyle || '',
    nationality: payload.nationality,
    image: payload.image || '',
  });

  return Player.findById(player._id).populate(
    'team',
    'name shortName country primaryColor logo'
  );
}

export async function updatePlayer(playerId, payload) {
  assertValidObjectId(playerId, 'playerId');
  const player = await Player.findById(playerId);
  if (!player) {
    throw new ApiError('Player not found', HTTP_STATUS.NOT_FOUND);
  }

  const targetTeam = payload.team || String(player.team);
  if (payload.team) {
    assertValidObjectId(payload.team, 'team');
    const teamExists = await Team.findById(payload.team);
    if (!teamExists) {
      throw new ApiError('Referenced team not found', HTTP_STATUS.NOT_FOUND);
    }
  }

  const targetFullName = payload.fullName || player.fullName;
  if (payload.fullName || payload.team) {
    const duplicate = await Player.findOne({
      _id: { $ne: playerId },
      team: targetTeam,
      fullName: new RegExp(`^${escapeRegex(targetFullName)}$`, 'i'),
    });
    if (duplicate) {
      throw new ApiError(
        'Another player with this name already exists in the team',
        HTTP_STATUS.CONFLICT
      );
    }
  }

  for (const key of [
    'fullName',
    'shortName',
    'team',
    'role',
    'battingStyle',
    'bowlingStyle',
    'nationality',
    'image',
  ]) {
    if (payload[key] !== undefined) {
      player[key] = payload[key];
    }
  }

  await player.save();
  return Player.findById(player._id).populate(
    'team',
    'name shortName country primaryColor logo'
  );
}

export async function deletePlayer(playerId) {
  assertValidObjectId(playerId, 'playerId');
  const player = await Player.findById(playerId);
  if (!player) {
    throw new ApiError('Player not found', HTTP_STATUS.NOT_FOUND);
  }

  const activeMatchRef = await Match.exists({
    $or: [{ teamA: player.team }, { teamB: player.team }],
    status: { $in: ['LIVE', 'UPCOMING'] },
  });

  if (activeMatchRef) {
    throw new ApiError(
      'Cannot delete player belonging to a team with active LIVE or UPCOMING matches',
      HTTP_STATUS.CONFLICT
    );
  }

  await Player.deleteOne({ _id: playerId });
  return { id: String(player._id), deleted: true };
}
