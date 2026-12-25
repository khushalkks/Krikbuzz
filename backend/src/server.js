import http from 'node:http';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { recoverPendingCommentaryJobs } from './jobs/aiCommentary.job.js';
import {
  startDemoSimulator,
  stopDemoSimulator,
} from './jobs/demoSimulator.job.js';
import {
  startSportmonksSyncScheduler,
  stopSportmonksSyncScheduler,
} from './jobs/sportmonksSync.job.js';
import { attachWebSocketServer } from './websocket/wsServer.js';

export async function startServer({
  port = env.port,
  mongodbUri = env.mongodbUri,
  expressApp = app,
  enableWebSocket = true,
  wsOptions = {},
} = {}) {
  const dbResult = await connectDatabase(mongodbUri);

  if (dbResult.connected) {
    console.info(`[db] ${dbResult.message}`);
    recoverPendingCommentaryJobs().catch(() => {});
    startSportmonksSyncScheduler();
    startDemoSimulator();
  } else if (dbResult.status === 'unconfigured') {
    console.warn(`[db] ${dbResult.message}`);
  } else {
    console.error(`[db] Connection failed: ${dbResult.error}`);
  }

  const server = http.createServer(expressApp);
  const wsEngine = enableWebSocket
    ? attachWebSocketServer(server, wsOptions)
    : null;

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address();
  const activePort = typeof address === 'object' && address ? address.port : port;
  console.info(
    `[server] Krikbuzz Live backend listening on port ${activePort} (${env.nodeEnv})`
  );

  return { server, wsEngine, dbResult, port: activePort };
}

export async function shutdownServer(serverOrHandle, signal = 'SIGTERM') {
  console.info(`[server] Received ${signal}. Shutting down gracefully...`);

  stopSportmonksSyncScheduler();
  stopDemoSimulator();

  const server =
    serverOrHandle && 'server' in serverOrHandle
      ? serverOrHandle.server
      : serverOrHandle;
  const wsEngine =
    serverOrHandle && 'wsEngine' in serverOrHandle
      ? serverOrHandle.wsEngine
      : null;

  if (wsEngine) {
    await wsEngine.close();
  }

  if (server && server.listening) {
    await new Promise((resolve) => {
      server.close(() => resolve());
    });
  }

  await disconnectDatabase();
  console.info('[server] HTTP server and database connections closed.');
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  let activeHandle = null;

  startServer()
    .then((handle) => {
      activeHandle = handle;
    })
    .catch(async (error) => {
      console.error('[server] Fatal startup error:', error.message);
      await disconnectDatabase();
      process.exit(1);
    });

  const handleSignal = (signal) => {
    shutdownServer(activeHandle, signal)
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  };

  process.on('SIGINT', () => handleSignal('SIGINT'));
  process.on('SIGTERM', () => handleSignal('SIGTERM'));
}
