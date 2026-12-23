import { Router } from 'express';
import { getMatchInnings } from '../controllers/inningsController.js';
import {
  getLiveMatchesHandler,
  getMatch,
  getMatches,
  getMatchScorecardHandler,
  getUpcomingMatchesHandler,
} from '../controllers/matchController.js';
import {
  getInningsBallsHandler,
  getInningsScorecardHandler,
  getInningsSummaryHandler,
} from '../controllers/scoringController.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { matchListQuerySchema } from '../validators/matchValidators.js';
import { ballListQuerySchema } from '../validators/scoringValidators.js';

const router = Router();

router.get('/', validateRequest(matchListQuerySchema, 'query'), getMatches);
router.get('/live', getLiveMatchesHandler);
router.get('/upcoming', getUpcomingMatchesHandler);
router.get('/:matchId', getMatch);
router.get('/:matchId/innings', getMatchInnings);
router.get('/:matchId/scorecard', getMatchScorecardHandler);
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
