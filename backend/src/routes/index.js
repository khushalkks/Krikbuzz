import { Router } from 'express';
import achievementRoutes from './achievementRoutes.js';
import adminRoutes from './adminRoutes.js';
import aiRoutes from '../modules/ai/ai.routes.js';
import authRoutes from './authRoutes.js';
import chatRoutes from './chatRoutes.js';
import healthRoutes from './healthRoutes.js';
import leaderboardRoutes from './leaderboardRoutes.js';
import matchRoutes from './matchRoutes.js';
import newsRoutes from './newsRoutes.js';
import playerRoutes from './playerRoutes.js';
import predictionRoutes from './predictionRoutes.js';
import teamRoutes from './teamRoutes.js';
import tournamentRoutes from './tournamentRoutes.js';
import userRoutes from './userRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/teams', teamRoutes);
router.use('/players', playerRoutes);
router.use('/matches', matchRoutes);
router.use('/news', newsRoutes);
router.use('/predictions', predictionRoutes);
router.use('/leaderboard', leaderboardRoutes);
router.use('/achievements', achievementRoutes);
router.use('/tournaments', tournamentRoutes);
router.use('/chat', chatRoutes);
router.use('/ai', aiRoutes);
router.use('/admin', adminRoutes);

export default router;
