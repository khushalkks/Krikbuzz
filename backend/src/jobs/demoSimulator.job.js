import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { SIMULATOR_CONFIG } from '../constants/appConstants.js';
import {
  ensureDemoMatch,
  simulateNextDemoBall,
} from '../services/demoSimulatorService.js';

let simulatorTimer = null;
const simStats = {
  enabled: false,
  intervalMs: SIMULATOR_CONFIG.INTERVAL_MS,
  ticksCount: 0,
  lastTickAt: null,
  lastError: null,
};

export function startDemoSimulator({
  intervalMs = SIMULATOR_CONFIG.INTERVAL_MS,
  force = false,
} = {}) {
  if (!force && env.nodeEnv === 'test') {
    simStats.enabled = false;
    return null;
  }
  if (mongoose.connection.readyState !== 1) {
    simStats.enabled = false;
    return null;
  }
  if (simulatorTimer) {
    return simulatorTimer;
  }

  simStats.enabled = true;
  simStats.intervalMs = intervalMs;

  ensureDemoMatch()
    .then(() => simulateNextDemoBall())
    .then(() => {
      simStats.ticksCount += 1;
      simStats.lastTickAt = new Date().toISOString();
      simStats.lastError = null;
    })
    .catch((err) => {
      simStats.lastError = err?.message || 'Initial demo tick failed';
    });

  simulatorTimer = setInterval(() => {
    if (mongoose.connection.readyState !== 1) return;
    simulateNextDemoBall()
      .then(() => {
        simStats.ticksCount += 1;
        simStats.lastTickAt = new Date().toISOString();
        simStats.lastError = null;
      })
      .catch((err) => {
        simStats.lastError = err?.message || 'Demo simulator tick error';
      });
  }, intervalMs);

  if (typeof simulatorTimer.unref === 'function') {
    simulatorTimer.unref();
  }

  return simulatorTimer;
}

export function stopDemoSimulator() {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
  simStats.enabled = false;
}

export function getDemoSimulatorStats() {
  return { ...simStats };
}
