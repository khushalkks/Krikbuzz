import { getDatabaseStatus } from '../config/database.js';
import { env } from '../config/env.js';

/**
 * Builds non-sensitive service health metadata for /api/health.
 */
export function getHealthStatus() {
  const dbStatus = getDatabaseStatus(env.mongodbUri);
  const appStatus = dbStatus === 'connected' ? 'ok' : 'degraded';

  return {
    success: true,
    status: appStatus,
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
    },
    environment: env.nodeEnv,
  };
}
