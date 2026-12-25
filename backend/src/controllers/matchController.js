import { HTTP_STATUS } from '../constants/httpStatus.js';
import {
  startDemoSimulator,
  stopDemoSimulator,
} from '../jobs/demoSimulator.job.js';
import { aiService } from '../modules/ai/ai.service.js';
import { sendMatchChatMessage } from '../services/chatService.js';
import { simulateNextDemoBall } from '../services/demoSimulatorService.js';
import { getMatchLeaderboard } from '../services/leaderboardService.js';
import {
  createMatch,
  deleteMatch,
  getLiveMatches,
  getMatchBallsSince,
  getMatchById,
  getMatchScorecard,
  getUpcomingMatches,
  listMatches,
  updateMatch,
} from '../services/matchService.js';
import { submitMatchOverPrediction } from '../services/predictionService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveMatchObjectId } from '../utils/matchResolver.js';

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

export const getMatchBallsSinceHandler = asyncHandler(async (req, res) => {
  const result = await getMatchBallsSince(req.params.matchId, {
    since: req.query.since,
    limit: req.query.limit,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const postMatchPredictionHandler = asyncHandler(async (req, res) => {
  const resolvedId = await resolveMatchObjectId(req.params.matchId, 'matchId');
  const result = await submitMatchOverPrediction({
    matchId: resolvedId,
    userId: req.user.id,
    inningsNumber: req.body?.innings,
    over: req.body?.over,
    bucket: req.body?.bucket ?? req.body?.selectedBucket,
  });
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Prediction submitted',
    ...result,
  });
});

export const getMatchLeaderboardHandler = asyncHandler(async (req, res) => {
  const resolvedId = await resolveMatchObjectId(req.params.matchId, 'matchId');
  const result = await getMatchLeaderboard(resolvedId, {
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 100,
    currentUserId: req.user?.id || null,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    leaderboard: result.entries,
    ...result,
  });
});

export const postMatchChatHandler = asyncHandler(async (req, res) => {
  const resolvedId = await resolveMatchObjectId(req.params.matchId, 'matchId');
  const text = req.body?.text ?? req.body?.content ?? '';
  if (!String(text).trim()) {
    throw new ApiError('text is required', HTTP_STATUS.BAD_REQUEST);
  }
  const result = await sendMatchChatMessage({
    matchId: resolvedId,
    userId: req.user.id,
    userRole: req.user.role,
    text: String(text),
  });
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const postMatchAskHandler = asyncHandler(async (req, res) => {
  const resolvedId = await resolveMatchObjectId(req.params.matchId, 'matchId');
  const question = String(req.body?.question || '').trim();
  if (question.length < 2) {
    throw new ApiError('question must be at least 2 characters', HTTP_STATUS.BAD_REQUEST);
  }
  const result = await aiService.askMatchQuestion({
    matchId: resolvedId,
    userId: req.user.id,
    question,
    conversationId: req.body?.conversationId || null,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    answer: result.answer?.content || '',
    details: result.answer,
    conversation: result.conversation,
  });
});

export const postMatchSimulateHandler = asyncHandler(async (req, res) => {
  const action = String(req.body?.action || 'tick').toLowerCase();
  if (action === 'start') {
    startDemoSimulator({ force: true });
  } else if (action === 'stop') {
    stopDemoSimulator();
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      action: 'stopped',
    });
  }

  const resolvedId = await resolveMatchObjectId(req.params.matchId, 'matchId');
  const simulated = await simulateNextDemoBall({
    customDelivery: req.body?.delivery || null,
  });
  return res.status(HTTP_STATUS.CREATED).json({
    success: true,
    action,
    requestedMatchId: req.params.matchId,
    resolvedMatchId: resolvedId,
    ...simulated,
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
