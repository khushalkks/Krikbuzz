import { Router } from 'express';
import {
  getGlobalLeaderboardHandler,
  getMatchLeaderboardHandler,
  getMonthlyLeaderboardHandler,
  getMyAchievementsHandler,
  getMyLeaderboardHistoryHandler,
  getMyLeaderboardProfileHandler,
  getMyLeaderboardRanksHandler,
  getTournamentLeaderboardHandler,
  getUserLeaderboardProfileHandler,
  getWeeklyLeaderboardHandler,
} from '../controllers/leaderboardController.js';
import {
  authenticateUser,
  optionalAuthenticateUser,
} from '../middleware/authMiddleware.js';
import { predictionRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { leaderboardQuerySchema } from '../validators/leaderboardValidators.js';
import { historyQuerySchema } from '../validators/predictionValidators.js';

const router = Router();

router.use(predictionRateLimiter);

// Public leaderboards (populate myEntry if Bearer token supplied)
router.get(
  '/global',
  optionalAuthenticateUser,
  validateRequest(leaderboardQuerySchema, 'query'),
  getGlobalLeaderboardHandler
);
router.get(
  '/weekly',
  optionalAuthenticateUser,
  validateRequest(leaderboardQuerySchema, 'query'),
  getWeeklyLeaderboardHandler
);
router.get(
  '/monthly',
  optionalAuthenticateUser,
  validateRequest(leaderboardQuerySchema, 'query'),
  getMonthlyLeaderboardHandler
);
router.get(
  '/tournament/:tournamentId',
  optionalAuthenticateUser,
  validateRequest(leaderboardQuerySchema, 'query'),
  getTournamentLeaderboardHandler
);
router.get(
  '/match/:matchId',
  optionalAuthenticateUser,
  validateRequest(leaderboardQuerySchema, 'query'),
  getMatchLeaderboardHandler
);

// Authenticated personal leaderboard profile, achievements, history & ranks
router.get('/me', authenticateUser, getMyLeaderboardProfileHandler);
router.get('/me/achievements', authenticateUser, getMyAchievementsHandler);
router.get(
  '/me/history',
  authenticateUser,
  validateRequest(historyQuerySchema, 'query'),
  getMyLeaderboardHistoryHandler
);
router.get('/me/ranks', authenticateUser, getMyLeaderboardRanksHandler);

// Public user leaderboard profile (safe projection only)
router.get('/users/:userId', getUserLeaderboardProfileHandler);

export default router;
