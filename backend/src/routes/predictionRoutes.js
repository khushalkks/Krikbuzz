import { Router } from 'express';
import {
  getActiveMatchRoundsHandler,
  getMyPredictionHistoryHandler,
  getMyPredictionStatsHandler,
  getMyRoundPredictionHandler,
  getPredictionRoundHandler,
  postSubmitPredictionHandler,
  putUpdatePredictionHandler,
} from '../controllers/predictionController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';
import { predictionRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  historyQuerySchema,
  submitPredictionSchema,
} from '../validators/predictionValidators.js';

const router = Router();

router.use(predictionRateLimiter);

// Public round queries
router.get('/matches/:matchId/active', getActiveMatchRoundsHandler);
router.get('/rounds/:roundId', getPredictionRoundHandler);

// Authenticated user prediction endpoints
router.get(
  '/rounds/:roundId/my-prediction',
  authenticateUser,
  getMyRoundPredictionHandler
);
router.post(
  '/rounds/:roundId/submit',
  authenticateUser,
  validateRequest(submitPredictionSchema),
  postSubmitPredictionHandler
);
router.put(
  '/rounds/:roundId/submit',
  authenticateUser,
  validateRequest(submitPredictionSchema),
  putUpdatePredictionHandler
);
router.get(
  '/me/history',
  authenticateUser,
  validateRequest(historyQuerySchema, 'query'),
  getMyPredictionHistoryHandler
);
router.get('/me/stats', authenticateUser, getMyPredictionStatsHandler);

export default router;
