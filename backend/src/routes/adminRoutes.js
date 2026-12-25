import { Router } from 'express';
import { USER_ROLES } from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getAdminDiagnostics } from '../services/healthService.js';
import { runSportmonksSync } from '../services/sportmonksSyncService.js';
import chatAdminRoutes from './chatAdminRoutes.js';
import {
  createAdminInnings,
  updateAdminInnings,
} from '../controllers/inningsController.js';
import {
  createAdminMatch,
  deleteAdminMatch,
  updateAdminMatch,
} from '../controllers/matchController.js';
import {
  createAdminPlayer,
  deleteAdminPlayer,
  updateAdminPlayer,
} from '../controllers/playerController.js';
import {
  createAdminTeam,
  deleteAdminTeam,
  updateAdminTeam,
} from '../controllers/teamController.js';
import {
  patchAdminAchievementHandler,
  patchAdminTournamentHandler,
  postAdminAchievementHandler,
  postAdminTournamentHandler,
} from '../controllers/leaderboardController.js';
import {
  postAdminCancelRoundHandler,
  postAdminCreateRoundHandler,
  postAdminLockRoundHandler,
  postAdminSettleRoundHandler,
} from '../controllers/predictionController.js';
import {
  postInningsBall,
  postUndoLastBall,
} from '../controllers/scoringController.js';
import {
  authenticateUser,
  authorizeRoles,
} from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createInningsSchema,
  createMatchSchema,
  createPlayerSchema,
  createTeamSchema,
  updateInningsSchema,
  updateMatchSchema,
  updatePlayerSchema,
  updateTeamSchema,
} from '../validators/matchValidators.js';
import {
  submitBallSchema,
  undoBallSchema,
} from '../validators/scoringValidators.js';
import {
  cancelPredictionRoundSchema,
  createPredictionRoundSchema,
} from '../validators/predictionValidators.js';
import {
  createAchievementSchema,
  createTournamentSchema,
  updateAchievementSchema,
  updateTournamentSchema,
} from '../validators/leaderboardValidators.js';

const router = Router();

// All /api/admin routes strictly enforce JWT authentication
router.use(authenticateUser);

// Live ball-by-ball scoring routes allow ADMIN or explicitly authorized SCORER
router.post(
  '/matches/:matchId/innings/:inningsId/balls',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.SCORER),
  validateRequest(submitBallSchema),
  postInningsBall
);
router.post(
  '/matches/:matchId/innings/:inningsId/undo-last-ball',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.SCORER),
  validateRequest(undoBallSchema),
  postUndoLastBall
);

// Fan Zone moderation routes allow ADMIN or MODERATOR
router.use('/chat', chatAdminRoutes);

// All remaining administrative routes strictly enforce ADMIN role
router.use(authorizeRoles(USER_ROLES.ADMIN));

router.get('/diagnostics', (_req, res) => {
  res.status(HTTP_STATUS.OK).json(getAdminDiagnostics());
});

router.post('/sync/sportmonks', async (_req, res, next) => {
  try {
    const result = await runSportmonksSync({
      includeUpcoming: true,
      forceUpcoming: true,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

// Teams
router.post('/teams', validateRequest(createTeamSchema), createAdminTeam);
router.patch(
  '/teams/:teamId',
  validateRequest(updateTeamSchema),
  updateAdminTeam
);
router.delete('/teams/:teamId', deleteAdminTeam);

// Players
router.post(
  '/players',
  validateRequest(createPlayerSchema),
  createAdminPlayer
);
router.patch(
  '/players/:playerId',
  validateRequest(updatePlayerSchema),
  updateAdminPlayer
);
router.delete('/players/:playerId', deleteAdminPlayer);

// Matches
router.post('/matches', validateRequest(createMatchSchema), createAdminMatch);
router.patch(
  '/matches/:matchId',
  validateRequest(updateMatchSchema),
  updateAdminMatch
);
router.delete('/matches/:matchId', deleteAdminMatch);

// Innings
router.post(
  '/matches/:matchId/innings',
  validateRequest(createInningsSchema),
  createAdminInnings
);
router.patch(
  '/innings/:inningsId',
  validateRequest(updateInningsSchema),
  updateAdminInnings
);

// Predictions (ADMIN only)
router.post(
  '/predictions/rounds',
  validateRequest(createPredictionRoundSchema),
  postAdminCreateRoundHandler
);
router.post('/predictions/rounds/:roundId/lock', postAdminLockRoundHandler);
router.post('/predictions/rounds/:roundId/settle', postAdminSettleRoundHandler);
router.post(
  '/predictions/rounds/:roundId/cancel',
  validateRequest(cancelPredictionRoundSchema),
  postAdminCancelRoundHandler
);

// Tournaments & Achievements (ADMIN only)
router.post(
  '/tournaments',
  validateRequest(createTournamentSchema),
  postAdminTournamentHandler
);
router.patch(
  '/tournaments/:tournamentId',
  validateRequest(updateTournamentSchema),
  patchAdminTournamentHandler
);
router.post(
  '/achievements',
  validateRequest(createAchievementSchema),
  postAdminAchievementHandler
);
router.patch(
  '/achievements/:achievementId',
  validateRequest(updateAchievementSchema),
  patchAdminAchievementHandler
);

export default router;
