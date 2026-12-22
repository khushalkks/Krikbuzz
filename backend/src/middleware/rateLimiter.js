import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import {
  AUTH_RATE_LIMIT_CONFIG,
  RATE_LIMIT_CONFIG,
} from '../constants/appConstants.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';

export const apiRateLimiter = rateLimit({
  windowMs: RATE_LIMIT_CONFIG.WINDOW_MS,
  max: RATE_LIMIT_CONFIG.MAX_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
  },
});

export const authRateLimiter = rateLimit({
  windowMs: AUTH_RATE_LIMIT_CONFIG.WINDOW_MS,
  max: AUTH_RATE_LIMIT_CONFIG.MAX_ATTEMPTS,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please wait before retrying.',
  },
});
