import crypto from 'node:crypto';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import apiRoutes from './routes/index.js';

function parseCorsOrigins(clientUrl) {
  return new Set(
    String(clientUrl || '')
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean)
  );
}

export function createApp({
  enableRateLimiter = true,
  registerTestRoutes = null,
} = {}) {
  const app = express();
  const allowedOrigins = parseCorsOrigins(env.clientUrl);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = String(origin).trim().replace(/\/$/, '');
        if (allowedOrigins.size === 0 || allowedOrigins.has(normalized)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  // Assign request correlation ID & record latency/rate-limit structured telemetry
  app.use((req, res, next) => {
    const reqId = String(req.headers['x-request-id'] || '').trim() || crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader('X-Request-Id', reqId);

    const startNs = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      if (env.nodeEnv !== 'test' && (res.statusCode >= 400 || durationMs > 750)) {
        const logEntry = JSON.stringify({
          scope: 'http',
          requestId: reqId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs: Number(durationMs.toFixed(1)),
          ...(res.statusCode === 429 ? { event: 'rate_limit_triggered' } : {}),
          timestamp: new Date().toISOString(),
        });
        if (res.statusCode >= 500) console.error(logEntry);
        else console.warn(logEntry);
      }
    });
    next();
  });

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  if (enableRateLimiter) {
    app.use('/api', apiRateLimiter);
  }

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      service: 'Krikbuzz Live Backend API',
      health: '/api/health',
      websocket: env.wsPath,
    });
  });

  app.use('/api', apiRoutes);

  if (typeof registerTestRoutes === 'function') {
    registerTestRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
