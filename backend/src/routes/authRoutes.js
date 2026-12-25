import { Router } from 'express';
import { USER_ROLES } from '../constants/appConstants.js';
import {
  adminStatusCheck,
  createWsTicket,
  getMe,
  login,
  logout,
  register,
} from '../controllers/authController.js';
import {
  authenticateUser,
  authorizeRoles,
} from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

const router = Router();

router.post(
  '/register',
  authRateLimiter,
  validateRequest(registerSchema),
  register
);

router.post(
  '/signup',
  authRateLimiter,
  validateRequest(registerSchema),
  register
);

router.post('/login', authRateLimiter, validateRequest(loginSchema), login);

router.get('/me', authenticateUser, getMe);

router.post('/ws-ticket', authenticateUser, createWsTicket);

router.post('/logout', logout);

// Protected ADMIN-only route for role-based authorization checks
router.get(
  '/admin-check',
  authenticateUser,
  authorizeRoles(USER_ROLES.ADMIN),
  adminStatusCheck
);

export default router;
