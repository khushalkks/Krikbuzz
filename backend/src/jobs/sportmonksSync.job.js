import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { isSportmonksConfigured } from '../services/sportmonksClient.js';
import { runSportmonksSync } from '../services/sportmonksSyncService.js';

let syncTimer = null;
const jobStats = {
  enabled: false,
  lastRunAt: null,
  lastSuccessAt: null,
  lastResult: null,
  lastError: null,
};

async function executeSyncTick({ forceUpcoming = false } = {}) {
  if (mongoose.connection.readyState !== 1) {
    return { skipped: true, reason: 'Database not connected' };
  }
  jobStats.lastRunAt = new Date().toISOString();
  try {
    const result = await runSportmonksSync({
      includeUpcoming: true,
      forceUpcoming,
    });
    jobStats.lastResult = result;
    if (!result?.skipped) {
      jobStats.lastSuccessAt = new Date().toISOString();
      jobStats.lastError = null;
    }
    return result;
  } catch (err) {
    jobStats.lastError = err?.message || 'Sportmonks sync failed';
    console.warn(`[sportmonks] Sync error: ${jobStats.lastError}`);
    return { skipped: false, error: jobStats.lastError };
  }
}

export function startSportmonksSyncScheduler() {
  if (
    env.nodeEnv === 'test' ||
    !env.sportmonksSyncEnabled ||
    !isSportmonksConfigured()
  ) {
    jobStats.enabled = false;
    return null;
  }

  if (syncTimer) {
    return syncTimer;
  }

  jobStats.enabled = true;
  // Trigger an initial non-blocking sync on boot so live fixtures appear right away
  executeSyncTick({ forceUpcoming: true }).then((res) => {
    if (res && !res.error && !res.skipped) {
      console.info(
        `[sportmonks] Synced ${res.liveCount} live and ${res.upcomingOrRecentCount} scheduled/recent fixture(s).`
      );
    }
  });

  syncTimer = setInterval(() => {
    executeSyncTick({ forceUpcoming: false }).catch(() => {});
  }, env.sportmonksSyncIntervalMs);

  if (typeof syncTimer.unref === 'function') {
    syncTimer.unref();
  }

  return syncTimer;
}

export function stopSportmonksSyncScheduler() {
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = null;
  }
  jobStats.enabled = false;
}

export function getSportmonksSyncStats() {
  return {
    configured: isSportmonksConfigured(),
    enabled: Boolean(env.sportmonksSyncEnabled && isSportmonksConfigured()),
    intervalMs: env.sportmonksSyncIntervalMs,
    ...jobStats,
  };
}
