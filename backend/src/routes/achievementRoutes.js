import { Router } from 'express';
import { getAchievementsCatalogueHandler } from '../controllers/leaderboardController.js';

const router = Router();

router.get('/', getAchievementsCatalogueHandler);

export default router;
