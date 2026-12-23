import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  createMatch,
  deleteMatch,
  getLiveMatches,
  getMatchById,
  getMatchScorecard,
  getUpcomingMatches,
  listMatches,
  updateMatch,
} from '../services/matchService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMatches = asyncHandler(async (req, res) => {
  const result = await listMatches(req.validatedQuery || req.query);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    matches: result.matches,
    pagination: result.pagination,
  });
});

export const getLiveMatchesHandler = asyncHandler(async (_req, res) => {
  const matches = await getLiveMatches();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    count: matches.length,
    matches,
  });
});

export const getUpcomingMatchesHandler = asyncHandler(async (_req, res) => {
  const matches = await getUpcomingMatches();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    count: matches.length,
    matches,
  });
});

export const getMatch = asyncHandler(async (req, res) => {
  const match = await getMatchById(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    match,
  });
});

export const getMatchScorecardHandler = asyncHandler(async (req, res) => {
  const scorecard = await getMatchScorecard(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    match: scorecard.match,
    innings: scorecard.innings,
  });
});

export const createAdminMatch = asyncHandler(async (req, res) => {
  const match = await createMatch(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Match created successfully',
    match,
  });
});

export const updateAdminMatch = asyncHandler(async (req, res) => {
  const match = await updateMatch(req.params.matchId, req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Match updated successfully',
    match,
  });
});

export const deleteAdminMatch = asyncHandler(async (req, res) => {
  const result = await deleteMatch(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Match deleted successfully',
    ...result,
  });
});
