import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(req, _res, next) {
  next(
    new ApiError(
      `Route not found: ${req.method} ${req.originalUrl}`,
      HTTP_STATUS.NOT_FOUND
    )
  );
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Validation failed',
      errors: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  const statusCode =
    err?.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;

  const isServerError = statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR;
  const message =
    isServerError && env.nodeEnv === 'production'
      ? 'Internal server error'
      : err?.message || 'Internal server error';

  const payload = {
    success: false,
    message,
  };

  if (err?.details && env.nodeEnv !== 'production') {
    payload.details = err.details;
  }

  if (isServerError && env.nodeEnv === 'development' && err?.stack) {
    payload.stack = err.stack;
  }

  return res.status(statusCode).json(payload);
}
