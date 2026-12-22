import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { HTTP_STATUS } from '../src/constants/httpStatus.js';
import { ApiError } from '../src/utils/ApiError.js';
import { asyncHandler } from '../src/utils/asyncHandler.js';

describe('Express App, Health Endpoint & Error Middleware', () => {
  it('GET /api/health returns structured non-sensitive health payload', async () => {
    const app = createApp({ enableRateLimiter: false });
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(HTTP_STATUS.OK);
    expect(res.body.success).toBe(true);
    expect(['ok', 'degraded']).toContain(res.body.status);
    expect(typeof res.body.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.timestamp))).toBe(false);
    expect(res.body.database).toBeDefined();
    expect(typeof res.body.database.status).toBe('string');
    expect(res.body.environment).toBe('test');

    // Ensure sensitive configuration is never exposed
    expect(res.body.mongodbUri).toBeUndefined();
    expect(res.body.jwtSecret).toBeUndefined();
    expect(res.body.geminiApiKey).toBeUndefined();
  });

  it('returns 404 structured JSON for unknown routes', async () => {
    const app = createApp({ enableRateLimiter: false });
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(res.body).toEqual({
      success: false,
      message: 'Route not found: GET /api/does-not-exist',
    });
  });

  it('handles operational ApiError, unexpected errors, and ZodError via global errorHandler', async () => {
    const app = createApp({
      enableRateLimiter: false,
      registerTestRoutes: (testApp) => {
        testApp.get(
          '/api/test-operational-error',
          asyncHandler(async () => {
            throw new ApiError('Match not found', HTTP_STATUS.NOT_FOUND, {
              resource: 'match',
            });
          })
        );

        testApp.get(
          '/api/test-unexpected-error',
          asyncHandler(async () => {
            throw new Error('Unexpected runtime failure');
          })
        );

        testApp.get(
          '/api/test-zod-error',
          asyncHandler(async () => {
            z.object({ name: z.string().min(3) }).parse({ name: 'a' });
          })
        );
      },
    });

    const opRes = await request(app).get('/api/test-operational-error');
    expect(opRes.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(opRes.body.success).toBe(false);
    expect(opRes.body.message).toBe('Match not found');
    expect(opRes.body.details).toEqual({ resource: 'match' });

    const unexpectedRes = await request(app).get('/api/test-unexpected-error');
    expect(unexpectedRes.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    expect(unexpectedRes.body.success).toBe(false);
    expect(unexpectedRes.body.message).toBe('Unexpected runtime failure');

    const zodRes = await request(app).get('/api/test-zod-error');
    expect(zodRes.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(zodRes.body.success).toBe(false);
    expect(zodRes.body.message).toBe('Validation failed');
    expect(Array.isArray(zodRes.body.errors)).toBe(true);
    expect(zodRes.body.errors[0].path).toBe('name');
  });
});
