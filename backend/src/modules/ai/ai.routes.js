import { Router } from 'express';
import { authenticateUser } from '../../middleware/authMiddleware.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import {
  deleteConversationHandler,
  getAiHealthHandler,
  getConversationByIdHandler,
  getConversationsHandler,
  getLatestCommentaryHandler,
  getMatchAnalysisHandler,
  getMatchCommentaryHandler,
  getMatchInsightsHandler,
  getMatchSummaryHandler,
  getPlayerMatchAnalysisHandler,
  getTeamMatchAnalysisHandler,
  postAskMatchHandler,
  postConversationHandler,
  postGenerateCommentaryHandler,
  postGenerateSummaryHandler,
} from './ai.controller.js';
import {
  askQuestionSchema,
  commentaryQuerySchema,
  createConversationSchema,
  generateCommentarySchema,
  generateSummarySchema,
  summaryQuerySchema,
} from './ai.validation.js';

const router = Router();

// AI capability & status health check
router.get('/health', getAiHealthHandler);

// Commentary routes
router.get(
  '/matches/:matchId/commentary',
  validateRequest(commentaryQuerySchema, 'query'),
  getMatchCommentaryHandler
);
router.get('/matches/:matchId/commentary/latest', getLatestCommentaryHandler);
router.post(
  '/matches/:matchId/commentary/generate',
  authenticateUser,
  validateRequest(generateCommentarySchema),
  postGenerateCommentaryHandler
);

// Ask the Match conversational AI routes (strictly authenticated & ownership-enforced)
router.post(
  '/matches/:matchId/ask',
  authenticateUser,
  validateRequest(askQuestionSchema),
  postAskMatchHandler
);
router.get(
  '/matches/:matchId/conversations',
  authenticateUser,
  getConversationsHandler
);
router.post(
  '/matches/:matchId/conversations',
  authenticateUser,
  validateRequest(createConversationSchema),
  postConversationHandler
);
router.get(
  '/conversations/:conversationId',
  authenticateUser,
  getConversationByIdHandler
);
router.delete(
  '/conversations/:conversationId',
  authenticateUser,
  deleteConversationHandler
);

// Match summary & intelligence analysis routes
router.get(
  '/matches/:matchId/summary',
  validateRequest(summaryQuerySchema, 'query'),
  getMatchSummaryHandler
);
router.post(
  '/matches/:matchId/summary/generate',
  authenticateUser,
  validateRequest(generateSummarySchema),
  postGenerateSummaryHandler
);
router.get('/matches/:matchId/analysis', getMatchAnalysisHandler);
router.get('/matches/:matchId/insights', getMatchInsightsHandler);
router.get(
  '/matches/:matchId/players/:playerId/analysis',
  getPlayerMatchAnalysisHandler
);
router.get(
  '/matches/:matchId/teams/:teamId/analysis',
  getTeamMatchAnalysisHandler
);

export default router;
