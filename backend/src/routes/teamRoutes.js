import { Router } from 'express';
import {
  getTeam,
  getTeamPlayers,
  getTeams,
} from '../controllers/teamController.js';

const router = Router();

router.get('/', getTeams);
router.get('/:teamId', getTeam);
router.get('/:teamId/players', getTeamPlayers);

export default router;
