import { Router } from 'express';
import { getPlayer } from '../controllers/playerController.js';

const router = Router();

router.get('/:playerId', getPlayer);

export default router;
