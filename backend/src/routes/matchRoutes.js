import { Router } from 'express';
import { getMatchInnings } from '../controllers/inningsController.js';
import {
  getLiveMatchesHandler,
  getMatch,
  getMatches,
  getMatchScorecardHandler,
  getUpcomingMatchesHandler,
} from '../controllers/matchController.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { matchListQuerySchema } from '../validators/matchValidators.js';

const router = Router();

router.get('/', validateRequest(matchListQuerySchema, 'query'), getMatches);
router.get('/live', getLiveMatchesHandler);
router.get('/upcoming', getUpcomingMatchesHandler);
router.get('/:matchId', getMatch);
router.get('/:matchId/innings', getMatchInnings);
router.get('/:matchId/scorecard', getMatchScorecardHandler);

export default router;
