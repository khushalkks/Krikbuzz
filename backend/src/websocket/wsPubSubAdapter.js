import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import tls from 'node:tls';

const DEFAULT_CHANNEL = 'krikbuzz:ws:events';

export function createMemoryPubSubBus() {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(50);
  return {
    publish(channel, message) {
      emitter.emit(channel, message);
    },
    subscribe(channel, listener) {
      emitter.on(channel, listener);
      return () => emitter.off(channel, listener);
    },
  };
}

function encodeRespCommand(args) {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
  }
  return out;
}

function parseRespMessages(bufferRef, onMessage) {
  let data = bufferRef.value;
  while (data.length > 0) {
    if (!data.startsWith('*')) {
      const nl = data.indexOf('\r\n');
      if (nl === -1) break;
      data = data.slice(nl + 2);
      continue;
    }

    const firstCr = data.indexOf('\r\n');
    if (firstCr === -1) break;
    const count = Number(data.slice(1, firstCr));
    if (!Number.isInteger(count) || count <= 0) {
      data = data.slice(firstCr + 2);
      continue;
    }

    let offset = firstCr + 2;
    const items = [];
    let incomplete = false;

    for (let i = 0; i < count; i++) {
      if (offset >= data.length) {
        incomplete = true;
        break;
      }
      const typeChar = data[offset];
      const lineEnd = data.indexOf('\r\n', offset);
      if (lineEnd === -1) {
        incomplete = true;
        break;
      }
      if (typeChar === '$') {
        const len = Number(data.slice(offset + 1, lineEnd));
        if (len === -1) {
          items.push(null);
          offset = lineEnd + 2;
        } else {
          const valStart = lineEnd + 2;
          const valEnd = valStart + len;
          if (valEnd + 2 > data.length) {
            incomplete = true;
            break;
          }
          items.push(data.slice(valStart, valEnd));
          offset = valEnd + 2;
        }
      } else {
        items.push(data.slice(offset + 1, lineEnd));
        offset = lineEnd + 2;
      }
    }

    if (incomplete) break;
    data = data.slice(offset);
    onMessage(items);
  }
  bufferRef.value = data;
}

function connectRespSocket(redisUrl) {
  const parsed = new URL(redisUrl);
  const port = Number(parsed.port || (parsed.protocol === 'rediss:' ? 6380 : 6379));
  const host = parsed.hostname || '127.0.0.1';
  const password = decodeURIComponent(parsed.password || '');
  const useTls = parsed.protocol === 'rediss:';

  const socket = useTls
    ? tls.connect({ host, port })
    : net.createConnection({ host, port });
  if (typeof socket.unref === 'function') socket.unref();

  if (password) {
    socket.write(encodeRespCommand(['AUTH', password]));
  }
  return socket;
}

/**
 * Multi-instance WebSocket Pub/Sub adapter (G1).
 * Uses Redis Pub/Sub when REDIS_URL is configured, or an explicit shared in-process bus.
 */
export function createWsPubSubAdapter({
  redisUrl = '',
  bus = null,
  channel = DEFAULT_CHANNEL,
  onRemoteEvent = null,
} = {}) {
  const instanceId = crypto.randomUUID();
  let unsubMemory = null;
  let pubSocket = null;
  let subSocket = null;
  let closed = false;

  if (bus) {
    unsubMemory = bus.subscribe(channel, (raw) => {
      if (closed) return;
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!parsed || parsed.sourceInstanceId === instanceId) return;
        if (typeof onRemoteEvent === 'function' && parsed.envelope) {
          onRemoteEvent(parsed.envelope);
        }
      } catch {
        // Ignore malformed bus messages
      }
    });
  } else if (redisUrl) {
    try {
      pubSocket = connectRespSocket(redisUrl);
      subSocket = connectRespSocket(redisUrl);
      pubSocket.on('error', () => {});
      subSocket.on('error', () => {});

      const bufRef = { value: '' };
      subSocket.on('connect', () => {
        subSocket.write(encodeRespCommand(['SUBSCRIBE', channel]));
      });
      subSocket.on('data', (chunk) => {
        bufRef.value += chunk.toString('utf8');
        parseRespMessages(bufRef, (items) => {
          if (items[0] === 'message' && items[2]) {
            try {
              const parsed = JSON.parse(items[2]);
              if (parsed.sourceInstanceId === instanceId) return;
              if (typeof onRemoteEvent === 'function' && parsed.envelope) {
                onRemoteEvent(parsed.envelope);
              }
            } catch {
              // Ignore malformed Redis payloads
            }
          }
        });
      });
    } catch {
      pubSocket = null;
      subSocket = null;
    }
  }

  return {
    instanceId,
    mode: bus ? 'memory-bus' : redisUrl && pubSocket ? 'redis' : 'single-instance',
    publish(envelope) {
      if (closed || !envelope) return;
      const serialized = JSON.stringify({
        sourceInstanceId: instanceId,
        envelope,
      });

      if (bus) {
        bus.publish(channel, serialized);
        return;
      }

      if (pubSocket && pubSocket.writable) {
        pubSocket.write(encodeRespCommand(['PUBLISH', channel, serialized]));
      }
    },
    async close() {
      closed = true;
      if (typeof unsubMemory === 'function') {
        unsubMemory();
        unsubMemory = null;
      }
      if (pubSocket) {
        pubSocket.destroy();
        pubSocket = null;
      }
      if (subSocket) {
        subSocket.destroy();
        subSocket = null;
      }
    },
  };
}
