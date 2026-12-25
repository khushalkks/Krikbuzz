import { Router } from 'express';
import { getNewsHandler } from '../controllers/newsController.js';

const router = Router();

router.get('/', getNewsHandler);

export default router;
