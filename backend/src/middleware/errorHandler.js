import mongoose from 'mongoose';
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

export function errorHandler(err, req, res, _next) {
  const requestId = req?.requestId || undefined;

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

  if (err instanceof mongoose.Error.CastError) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: `Invalid ${err.path || 'identifier'} format`,
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({
      path: e.path,
      message: e.message,
    }));
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Database validation failed',
      errors,
    });
  }

  if (err?.code === 11000) {
    const duplicateField = Object.keys(err.keyPattern || {})[0] || 'resource';
    return res.status(HTTP_STATUS.CONFLICT).json({
      success: false,
      message: `Duplicate ${duplicateField} already exists`,
    });
  }

  const statusCode =
    err?.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;

  const isServerError = statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR;
  if (isServerError && env.nodeEnv !== 'test') {
    console.error(
      JSON.stringify({
        scope: 'error',
        requestId,
        statusCode,
        path: req?.originalUrl,
        message: err?.message || 'Unexpected internal server error',
        timestamp: new Date().toISOString(),
      })
    );
  }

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
