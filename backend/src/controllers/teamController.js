import { HTTP_STATUS } from '../constants/httpStatus.js';
import { listPlayersByTeam } from '../services/playerService.js';
import {
  createTeam,
  deleteTeam,
  getTeamById,
  listTeams,
  updateTeam,
} from '../services/teamService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getTeams = asyncHandler(async (_req, res) => {
  const teams = await listTeams();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    count: teams.length,
    teams,
  });
});

export const getTeam = asyncHandler(async (req, res) => {
  const team = await getTeamById(req.params.teamId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    team,
  });
});

export const getTeamPlayers = asyncHandler(async (req, res) => {
  const result = await listPlayersByTeam(req.params.teamId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    team: result.team,
    count: result.players.length,
    players: result.players,
  });
});

export const createAdminTeam = asyncHandler(async (req, res) => {
  const team = await createTeam(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Team created successfully',
    team,
  });
});

export const updateAdminTeam = asyncHandler(async (req, res) => {
  const team = await updateTeam(req.params.teamId, req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Team updated successfully',
    team,
  });
});

export const deleteAdminTeam = asyncHandler(async (req, res) => {
  const result = await deleteTeam(req.params.teamId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Team deleted successfully',
    ...result,
  });
});
