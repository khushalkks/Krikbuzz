import { HTTP_STATUS } from '../constants/httpStatus.js';
import { Innings } from '../models/Innings.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { Team } from '../models/Team.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidObjectId } from '../utils/objectId.js';

export async function listTeams() {
  return Team.find().sort({ name: 1 });
}

export async function getTeamById(teamId) {
  assertValidObjectId(teamId, 'teamId');
  const team = await Team.findById(teamId);
  if (!team) {
    throw new ApiError('Team not found', HTTP_STATUS.NOT_FOUND);
  }
  return team;
}

export async function createTeam(payload) {
  const existing = await Team.findOne({
    $or: [
      { name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i') },
      { shortName: payload.shortName.toUpperCase() },
    ],
  });

  if (existing) {
    throw new ApiError(
      'Team with this name or shortName already exists',
      HTTP_STATUS.CONFLICT
    );
  }

  return Team.create({
    name: payload.name,
    shortName: payload.shortName.toUpperCase(),
    country: payload.country,
    logo: payload.logo || '',
    primaryColor: payload.primaryColor || '#0284C7',
    homeGround: payload.homeGround || '',
  });
}

export async function updateTeam(teamId, payload) {
  assertValidObjectId(teamId, 'teamId');
  const team = await Team.findById(teamId);
  if (!team) {
    throw new ApiError('Team not found', HTTP_STATUS.NOT_FOUND);
  }

  if (payload.name || payload.shortName) {
    const orClauses = [];
    if (payload.name) {
      orClauses.push({ name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i') });
    }
    if (payload.shortName) {
      orClauses.push({ shortName: payload.shortName.toUpperCase() });
    }
    const conflict = await Team.findOne({
      _id: { $ne: teamId },
      $or: orClauses,
    });
    if (conflict) {
      throw new ApiError(
        'Another team with this name or shortName already exists',
        HTTP_STATUS.CONFLICT
      );
    }
  }

  const allowedUpdates = {};
  for (const key of [
    'name',
    'shortName',
    'country',
    'logo',
    'primaryColor',
    'homeGround',
  ]) {
    if (payload[key] !== undefined) {
      allowedUpdates[key] =
        key === 'shortName' ? payload[key].toUpperCase() : payload[key];
    }
  }

  Object.assign(team, allowedUpdates);
  await team.save();
  return team;
}

export async function deleteTeam(teamId) {
  assertValidObjectId(teamId, 'teamId');
  const team = await Team.findById(teamId);
  if (!team) {
    throw new ApiError('Team not found', HTTP_STATUS.NOT_FOUND);
  }

  const [matchRef, inningsRef, playerRef] = await Promise.all([
    Match.exists({
      $or: [
        { teamA: teamId },
        { teamB: teamId },
        { tossWinner: teamId },
        { winner: teamId },
      ],
    }),
    Innings.exists({
      $or: [{ battingTeam: teamId }, { bowlingTeam: teamId }],
    }),
    Player.exists({ team: teamId }),
  ]);

  if (matchRef || inningsRef || playerRef) {
    throw new ApiError(
      'Cannot delete team referenced by existing matches, innings, or players',
      HTTP_STATUS.CONFLICT
    );
  }

  await Team.deleteOne({ _id: teamId });
  return { id: String(team._id), deleted: true };
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
