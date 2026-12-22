import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ApiError } from './ApiError.js';

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || env.jwtSecret || '').trim();
  if (!secret) {
    throw new ApiError(
      'JWT authentication is not configured on the server',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
  return secret;
}

export function signAuthToken({ userId, role }) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      sub: String(userId),
      role,
    },
    secret,
    {
      expiresIn: env.jwtExpiresIn,
    }
  );
}

export function verifyAuthToken(token) {
  const secret = getJwtSecret();
  try {
    return jwt.verify(token, secret);
  } catch (error) {
    if (error?.name === 'TokenExpiredError') {
      throw new ApiError(
        'Authentication token has expired',
        HTTP_STATUS.UNAUTHORIZED
      );
    }
    throw new ApiError(
      'Invalid authentication token',
      HTTP_STATUS.UNAUTHORIZED
    );
  }
}
