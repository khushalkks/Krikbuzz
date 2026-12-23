import { Router } from 'express';
import { getMyProfile, updateMyProfile } from '../controllers/userController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { updateMeSchema } from '../validators/userValidators.js';

const router = Router();

router.use(authenticateUser);

router.get('/me', getMyProfile);
router.patch('/me', validateRequest(updateMeSchema), updateMyProfile);

export default router;
