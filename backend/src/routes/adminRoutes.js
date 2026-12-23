import { Router } from 'express';
import { USER_ROLES } from '../constants/appConstants.js';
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

// All remaining administrative routes strictly enforce ADMIN role
router.use(authorizeRoles(USER_ROLES.ADMIN));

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

export default router;
