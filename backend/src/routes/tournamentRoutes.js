import { Router } from 'express';
import {
  getTournamentHandler,
  getTournamentsHandler,
} from '../controllers/leaderboardController.js';

const router = Router();

router.get('/', getTournamentsHandler);
router.get('/:tournamentId', getTournamentHandler);

export default router;
