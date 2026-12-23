import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { aiService } from './ai.service.js';

export const getAiHealthHandler = asyncHandler(async (_req, res) => {
  const health = aiService.getAiModuleHealth();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...health,
  });
});

export const getMatchCommentaryHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await aiService.listMatchCommentary(req.params.matchId, {
    style: query.style || null,
    limit: query.limit ? Number(query.limit) : 24,
    page: query.page ? Number(query.page) : 1,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getLatestCommentaryHandler = asyncHandler(async (req, res) => {
  const latest = await aiService.getLatestMatchCommentary(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    commentary: latest,
  });
});

export const postGenerateCommentaryHandler = asyncHandler(async (req, res) => {
  const result = await aiService.generateBallCommentary({
    matchId: req.params.matchId,
    ballId: req.body.ballId || null,
    style: req.body.style || 'PROFESSIONAL',
    forceRegenerate: Boolean(req.body.forceRegenerate),
    skipStaleCheck: Boolean(req.body.forceRegenerate),
  });
  res.status(result.deduplicated ? HTTP_STATUS.OK : HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const postAskMatchHandler = asyncHandler(async (req, res) => {
  const result = await aiService.askMatchQuestion({
    matchId: req.params.matchId,
    userId: req.user.id,
    question: req.body.question,
    conversationId: req.body.conversationId || null,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getConversationsHandler = asyncHandler(async (req, res) => {
  const conversations = await aiService.listUserConversations({
    userId: req.user.id,
    matchId: req.params.matchId,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    conversations,
  });
});

export const postConversationHandler = asyncHandler(async (req, res) => {
  const conversation = await aiService.createConversation({
    userId: req.user.id,
    matchId: req.params.matchId,
    title: req.body?.title,
  });
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    conversation,
  });
});

export const getConversationByIdHandler = asyncHandler(async (req, res) => {
  const conversation = await aiService.getConversationById({
    conversationId: req.params.conversationId,
    userId: req.user.id,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    conversation,
  });
});

export const deleteConversationHandler = asyncHandler(async (req, res) => {
  const result = await aiService.deleteConversation({
    conversationId: req.params.conversationId,
    userId: req.user.id,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getMatchSummaryHandler = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await aiService.getMatchSummary({
    matchId: req.params.matchId,
    summaryType: query.summaryType || 'CURRENT',
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const postGenerateSummaryHandler = asyncHandler(async (req, res) => {
  const result = await aiService.generateMatchSummary({
    matchId: req.params.matchId,
    summaryType: req.body.summaryType || 'CURRENT',
    forceRegenerate: Boolean(req.body.forceRegenerate),
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getMatchAnalysisHandler = asyncHandler(async (req, res) => {
  const analysis = await aiService.getMatchAnalysis(req.params.matchId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    analysis,
  });
});

export const getMatchInsightsHandler = asyncHandler(async (req, res) => {
  const result = await aiService.getMatchInsights({
    matchId: req.params.matchId,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getPlayerMatchAnalysisHandler = asyncHandler(async (req, res) => {
  const playerAnalysis = await aiService.getPlayerMatchAnalysis({
    matchId: req.params.matchId,
    playerId: req.params.playerId,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    playerAnalysis,
  });
});

export const getTeamMatchAnalysisHandler = asyncHandler(async (req, res) => {
  const teamAnalysis = await aiService.getTeamMatchAnalysis({
    matchId: req.params.matchId,
    teamId: req.params.teamId,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    teamAnalysis,
  });
});
