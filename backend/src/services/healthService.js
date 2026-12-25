import { getDatabaseStatus } from '../config/database.js';
import { env } from '../config/env.js';
import { getCommentaryJobStats } from '../jobs/aiCommentary.job.js';
import { getDemoSimulatorStats } from '../jobs/demoSimulator.job.js';
import { getSportmonksSyncStats } from '../jobs/sportmonksSync.job.js';
import { geminiProvider } from '../modules/ai/ai.gemini.provider.js';
import { aiCacheService } from '../modules/ai/ai.cache.service.js';
import { leaderboardCache } from '../utils/leaderboardCache.js';
import { getWsHealthSnapshot } from '../websocket/wsServer.js';

/**
 * Builds non-sensitive service health metadata for GET /api/health.
 * Distinguishes application, database, WebSocket, and worker subsystems.
 */
export function getHealthStatus() {
  const dbStatus = getDatabaseStatus(env.mongodbUri);
  const ws = getWsHealthSnapshot();
  const commentaryJobs = getCommentaryJobStats();
  const appStatus = dbStatus === 'connected' ? 'ok' : 'degraded';

  return {
    success: true,
    status: appStatus,
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
    },
    websocket: {
      status: ws.status,
      connectedClients: ws.connectedClients,
      activeRooms: ws.activeMatchRooms + ws.activeChatRooms,
    },
    workers: {
      outboxPublisher:
        ws.status === 'standby'
          ? 'standby'
          : ws.publishFailures > 5
            ? 'degraded'
            : 'ok',
      aiCommentary: {
        enabled: env.aiEnabled && env.aiCommentaryEnabled,
        pendingInMemory: commentaryJobs.pendingInMemory,
        failedCount: commentaryJobs.failedCount,
      },
      sportmonksSync: {
        configured: getSportmonksSyncStats().configured,
        enabled: getSportmonksSyncStats().enabled,
        lastSuccessAt: getSportmonksSyncStats().lastSuccessAt,
      },
      demoSimulator: getDemoSimulatorStats(),
    },
    environment: env.nodeEnv,
  };
}

/**
 * Detailed diagnostics strictly for authenticated ADMIN observability.
 */
export function getAdminDiagnostics() {
  const ws = getWsHealthSnapshot();
  const commentaryJobs = getCommentaryJobStats();
  const mem = process.memoryUsage();

  return {
    success: true,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / (1024 * 1024)),
      heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
      heapTotal: Math.round(mem.heapTotal / (1024 * 1024)),
    },
    database: {
      status: getDatabaseStatus(env.mongodbUri),
    },
    websocket: ws,
    workers: {
      aiCommentary: commentaryJobs,
      sportmonksSync: getSportmonksSyncStats(),
      demoSimulator: getDemoSimulatorStats(),
    },
    aiProvider: geminiProvider.getStats(),
    caches: {
      aiEntries: aiCacheService.size(),
      leaderboardEntries: leaderboardCache.size ? leaderboardCache.size() : undefined,
    },
    environment: env.nodeEnv,
  };
}
