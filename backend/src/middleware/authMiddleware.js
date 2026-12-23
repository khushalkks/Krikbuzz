import { HTTP_STATUS } from '../constants/httpStatus.js';
import { User, toSafeUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAuthToken } from '../utils/jwt.js';

export async function authenticateUser(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(
        'Authorization token is required',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(
        'Authorization token is required',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.sub);
    if (!user) {
      throw new ApiError(
        'Authenticated user no longer exists',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    req.user = toSafeUser(user);
    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuthenticateUser(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return next();
    }
    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.sub);
    if (user) {
      req.user = toSafeUser(user);
    }
  } catch {
    // Public fallback on optional auth
  }
  return next();
}

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new ApiError('Authentication required', HTTP_STATUS.UNAUTHORIZED)
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          'Forbidden: you do not have permission to perform this action',
          HTTP_STATUS.FORBIDDEN
        )
      );
    }

    return next();
  };
}
