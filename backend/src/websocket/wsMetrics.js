export function createWsMetrics() {
  return {
    connectedClients: 0,
    totalConnectionsAccepted: 0,
    rejectedOrigins: 0,
    rejectedTickets: 0,
    rejectedCapacity: 0,
    eventsPublished: 0,
    publishRetries: 0,
    publishFailures: 0,
    replaysStarted: 0,
    replaysCompleted: 0,
    replayFailures: 0,
    snapshotFallbacks: 0,
    malformedMessages: 0,
    activeRoomCounts() {
      return {};
    },
  };
}

export function logWsEvent(level, event, details = {}) {
  if (process.env.NODE_ENV === 'test' && level !== 'error') {
    return;
  }
  const entry = {
    scope: 'ws',
    level,
    event,
    timestamp: new Date().toISOString(),
    ...details,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}
