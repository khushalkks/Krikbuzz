import { Router } from 'express';
import { USER_ROLES } from '../constants/appConstants.js';
import { getMatchInnings } from '../controllers/inningsController.js';
import {
  getLiveMatchesHandler,
  getMatch,
  getMatchBallsSinceHandler,
  getMatches,
  getMatchLeaderboardHandler,
  getMatchScorecardHandler,
  getUpcomingMatchesHandler,
  postMatchAskHandler,
  postMatchChatHandler,
  postMatchPredictionHandler,
  postMatchSimulateHandler,
} from '../controllers/matchController.js';
import {
  getInningsBallsHandler,
  getInningsScorecardHandler,
  getInningsSummaryHandler,
} from '../controllers/scoringController.js';
import {
  authenticateUser,
  authorizeRoles,
  optionalAuthenticateUser,
} from '../middleware/authMiddleware.js';
import {
  chatWriteRateLimiter,
  predictionRateLimiter,
} from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { matchListQuerySchema } from '../validators/matchValidators.js';
import { ballListQuerySchema } from '../validators/scoringValidators.js';

const router = Router();

router.get('/', validateRequest(matchListQuerySchema, 'query'), getMatches);
router.get('/live', getLiveMatchesHandler);
router.get('/upcoming', getUpcomingMatchesHandler);
router.get('/:matchId', getMatch);
router.get('/:matchId/balls', getMatchBallsSinceHandler);
router.get('/:matchId/innings', getMatchInnings);
router.get('/:matchId/scorecard', getMatchScorecardHandler);
router.post(
  '/:matchId/predictions',
  authenticateUser,
  predictionRateLimiter,
  postMatchPredictionHandler
);
router.get(
  '/:matchId/leaderboard',
  optionalAuthenticateUser,
  getMatchLeaderboardHandler
);
router.post(
  '/:matchId/chat',
  authenticateUser,
  chatWriteRateLimiter,
  postMatchChatHandler
);
router.post('/:matchId/ask', authenticateUser, postMatchAskHandler);
router.post(
  '/:matchId/simulate',
  authenticateUser,
  authorizeRoles(USER_ROLES.ADMIN),
  postMatchSimulateHandler
);
router.get(
  '/:matchId/innings/:inningsId/balls',
  validateRequest(ballListQuerySchema, 'query'),
  getInningsBallsHandler
);
router.get(
  '/:matchId/innings/:inningsId/scorecard',
  getInningsScorecardHandler
);
router.get(
  '/:matchId/innings/:inningsId/summary',
  getInningsSummaryHandler
);

export default router;
