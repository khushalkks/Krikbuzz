import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-phase5-jwt-secret';
const ALLOWED_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.CLIENT_URL = ALLOWED_ORIGIN;

const stores = {
  users: new Map(),
  teams: new Map(),
  players: new Map(),
  matches: new Map(),
  innings: new Map(),
  balls: new Map(),
  audits: new Map(),
  outbox: new Map(),
  tickets: new Map(),
};

let failNextAuditInsert = false;
let matchLookupDelayMs = 0;

function newObjectId() {
  return new mongoose.Types.ObjectId().toString();
}

function stripDocMethods(obj) {
  const copy = { ...obj };
  delete copy.toObject;
  delete copy.save;
  return structuredClone(copy);
}

function makeDoc(storeMap, data) {
  const id = data._id ? String(data._id) : newObjectId();
  const doc = {
    ...stripDocMethods(data),
    _id: id,
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    toObject() {
      return stripDocMethods(this);
    },
    async save() {
      this.updatedAt = new Date().toISOString();
      const persisted = makeDoc(storeMap, stripDocMethods(this));
      storeMap.set(String(this._id), persisted);
      return persisted;
    },
  };
  return doc;
}

function cloneStoreValues(sourceMap) {
  const copy = new Map();
  for (const [k, v] of sourceMap.entries()) {
    const raw = typeof v.toObject === 'function' ? v.toObject() : v;
    copy.set(k, makeDoc(sourceMap, raw));
  }
  return copy;
}

function matchCriteria(item, query = {}) {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or') {
      if (!val.some((sub) => matchCriteria(item, sub))) return false;
      continue;
    }
    if (val === null) {
      if (item[key] !== null && item[key] !== undefined) return false;
      continue;
    }
    if (val && typeof val === 'object' && !(val instanceof RegExp) && !(val instanceof Date)) {
      if ('$ne' in val) {
        if (val.$ne === true && item[key] === true) return false;
        if (val.$ne !== true && String(item[key]) === String(val.$ne)) return false;
        continue;
      }
      if ('$gt' in val || '$lte' in val) {
        const av = item[key] instanceof Date ? item[key].getTime() : Number(item[key] ?? new Date(item[key]).getTime());
        if ('$gt' in val) {
          const gv = val.$gt instanceof Date ? val.$gt.getTime() : Number(val.$gt);
          if (!(av > gv)) return false;
        }
        if ('$lte' in val) {
          const lv = val.$lte instanceof Date ? val.$lte.getTime() : Number(val.$lte);
          if (!(av <= lv)) return false;
        }
        continue;
      }
      if ('$in' in val) {
        if (!val.$in.map(String).includes(String(item[key]))) return false;
        continue;
      }
    }
    if (String(item[key]) !== String(val)) return false;
  }
  return true;
}

function buildQuery(items, single = false, delayMs = 0) {
  const populateSpecs = [];
  const api = {
    select() {
      return api;
    },
    populate(field) {
      populateSpecs.push(field);
      return api;
    },
    sort(sortObj) {
      const entries = Object.entries(sortObj || {});
      items = [...items].sort((a, b) => {
        for (const [field, dir] of entries) {
          const av = a[field] ?? 0;
          const bv = b[field] ?? 0;
          if (av < bv) return dir >= 0 ? -1 : 1;
          if (av > bv) return dir >= 0 ? 1 : -1;
        }
        return 0;
      });
      return api;
    },
    skip(n) {
      items = items.slice(n);
      return api;
    },
    limit(n) {
      items = items.slice(0, n);
      return api;
    },
    session() {
      return api;
    },
    async then(resolve, reject) {
      try {
        if (delayMs > 0) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
        const hydrated = items.map((doc) => {
          const clone =
            typeof doc.toObject === 'function'
              ? makeDoc(stores.matches, doc.toObject())
              : { ...doc };
          for (const field of populateSpecs) {
            const val = clone[field];
            if (!val) continue;
            const idStr = String(val._id || val);
            if (['teamA', 'teamB', 'tossWinner', 'winner', 'battingTeam', 'bowlingTeam'].includes(field)) {
              const t = stores.teams.get(idStr);
              if (t) clone[field] = t.toObject();
            } else if (
              [
                'striker',
                'nonStriker',
                'bowler',
                'dismissedPlayer',
                'fielder',
                'currentStriker',
                'currentNonStriker',
                'currentBowler',
              ].includes(field)
            ) {
              const p = stores.players.get(idStr);
              if (p) clone[field] = p.toObject();
            }
          }
          return clone;
        });
        return Promise.resolve(single ? hydrated[0] || null : hydrated).then(
          resolve,
          reject
        );
      } catch (err) {
        return Promise.reject(err).then(resolve, reject);
      }
    },
  };
  return api;
}

vi.mock('../src/config/database.js', () => ({
  getDatabaseStatus: vi.fn(() => 'connected'),
  connectDatabase: vi.fn(async () => ({ connected: true, status: 'connected', message: 'Mock DB connected' })),
  disconnectDatabase: vi.fn(async () => {}),
}));

vi.mock('../src/models/User.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    User: {
      findById(id) {
        const user = stores.users.get(String(id)) || null;
        return {
          select() {
            return Promise.resolve(user);
          },
          then(resolve, reject) {
            return Promise.resolve(user).then(resolve, reject);
          },
        };
      },
    },
  };
});

vi.mock('../src/models/Team.js', () => ({
  Team: {
    findById(id) {
      const item = stores.teams.get(String(id));
      return buildQuery(item ? [item] : [], true);
    },
  },
}));

vi.mock('../src/models/Player.js', () => ({
  Player: {
    find(query = {}) {
      const matched = Array.from(stores.players.values()).filter((p) =>
        matchCriteria(p, query)
      );
      return buildQuery(matched, false);
    },
  },
}));

vi.mock('../src/models/Match.js', () => ({
  Match: {
    findById(id) {
      const item = stores.matches.get(String(id));
      return buildQuery(item ? [item] : [], true);
    },
    async findOneAndUpdate(query, update) {
      const target = Array.from(stores.matches.values()).find((m) =>
        matchCriteria(m, query)
      );
      if (!target) return null;
      if (update?.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          target[k] = (Number(target[k]) || 0) + Number(delta);
        }
      }
      if (update?.$set) {
        Object.assign(target, update.$set);
      }
      await target.save();
      return target;
    },
  },
}));

vi.mock('../src/models/Innings.js', async () => {
  const actual = await vi.importActual('../src/models/Innings.js');
  return {
    formatOversFromLegalBalls: actual.formatOversFromLegalBalls,
    calculateRunRate: actual.calculateRunRate,
    Innings: {
      findById(id) {
        const item = stores.innings.get(String(id));
        return buildQuery(item ? [item] : [], true);
      },
      find(query = {}) {
        const matched = Array.from(stores.innings.values()).filter((i) =>
          matchCriteria(i, query)
        );
        return buildQuery(matched, false);
      },
    },
  };
});

vi.mock('../src/models/Ball.js', () => ({
  Ball: {
    findOne(query = {}) {
      const matched = Array.from(stores.balls.values()).filter((b) =>
        matchCriteria(b, query)
      );
      return buildQuery(matched, true);
    },
    find(query = {}) {
      const matched = Array.from(stores.balls.values()).filter((b) =>
        matchCriteria(b, query)
      );
      return buildQuery(matched, false);
    },
    async countDocuments(query = {}) {
      return Array.from(stores.balls.values()).filter((b) =>
        matchCriteria(b, query)
      ).length;
    },
    async create(docs) {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        const doc = makeDoc(stores.balls, payload);
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

vi.mock('../src/models/ScoringAudit.js', () => ({
  ScoringAudit: {
    async create(docs) {
      if (failNextAuditInsert) {
        failNextAuditInsert = false;
        throw new Error('Simulated audit rollback error');
      }
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        const doc = makeDoc(stores.audits, payload);
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

vi.mock('../src/models/OutboxEvent.js', () => ({
  OutboxEvent: {
    create: vi.fn(async (docs) => {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        const doc = makeDoc(stores.outbox, payload);
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    }),
    find(query = {}) {
      const matched = Array.from(stores.outbox.values()).filter((e) =>
        matchCriteria(e, query)
      );
      return buildQuery(matched, false, matchLookupDelayMs);
    },
    findOne(query = {}) {
      const matched = Array.from(stores.outbox.values()).filter((e) =>
        matchCriteria(e, query)
      );
      return buildQuery(matched, true);
    },
    async countDocuments(query = {}) {
      return Array.from(stores.outbox.values()).filter((e) =>
        matchCriteria(e, query)
      ).length;
    },
    async updateOne(query, update) {
      const target = Array.from(stores.outbox.values()).find((e) =>
        matchCriteria(e, query)
      );
      if (!target) return { modifiedCount: 0 };
      if (update?.$set) Object.assign(target, update.$set);
      await target.save();
      return { modifiedCount: 1 };
    },
  },
}));

vi.mock('../src/models/WsTicket.js', () => ({
  WsTicket: {
    async create(payload) {
      const doc = makeDoc(stores.tickets, payload);
      await doc.save();
      return doc;
    },
    async findOneAndUpdate(query, update) {
      const target = Array.from(stores.tickets.values()).find((t) =>
        matchCriteria(t, query)
      );
      if (!target) return null;
      if (update?.$set) Object.assign(target, update.$set);
      await target.save();
      return target;
    },
  },
}));

const { default: app } = await import('../src/app.js');
const { startServer, shutdownServer } = await import('../src/server.js');
const { createOutboxPublisher } = await import(
  '../src/websocket/outboxPublisher.js'
);

function signTokenFor(userDoc) {
  return jwt.sign(
    { sub: String(userDoc._id), role: userDoc.role },
    TEST_JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function connectWsClient(port, { origin = ALLOWED_ORIGIN, query = '' } = {}) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const suffix = query ? `?${query}` : '';
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${suffix}`, {
      headers: origin ? { Origin: origin } : {},
    });
    ws.on('message', (data) => {
      messages.push(JSON.parse(data.toString('utf8')));
    });
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', (err) => reject(err));
  });
}

async function waitForCondition(predicate, timeoutMs = 2500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting for WebSocket condition');
}

describe('Phase 5 Real-Time WebSocket Engine, Outbox & Replay', () => {
  let handle = null;
  let openClients = [];
  let adminToken;
  let userToken;
  let match1Id;
  let match2Id;
  let innings1Id;
  let kohliId;
  let rohitId;
  let cumminsId;

  beforeAll(() => {
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    vi.spyOn(mongoose, 'startSession').mockImplementation(async () => ({
      async withTransaction(fn) {
        const snapMatches = cloneStoreValues(stores.matches);
        const snapInnings = cloneStoreValues(stores.innings);
        const snapBalls = cloneStoreValues(stores.balls);
        const snapAudits = cloneStoreValues(stores.audits);
        const snapOutbox = cloneStoreValues(stores.outbox);
        try {
          return await fn();
        } catch (err) {
          stores.matches = snapMatches;
          stores.innings = snapInnings;
          stores.balls = snapBalls;
          stores.audits = snapAudits;
          stores.outbox = snapOutbox;
          throw err;
        }
      },
      async endSession() {},
    }));
  });

  beforeEach(async () => {
    failNextAuditInsert = false;
    matchLookupDelayMs = 0;
    openClients = [];
    Object.values(stores).forEach((m) => m.clear());

    const admin = makeDoc(stores.users, {
      name: 'Admin',
      username: 'admin_ws',
      email: 'admin@krikbuzz.live',
      role: 'ADMIN',
    });
    const fan = makeDoc(stores.users, {
      name: 'Viewer',
      username: 'viewer_ws',
      email: 'viewer@krikbuzz.live',
      role: 'USER',
    });
    await admin.save();
    await fan.save();
    adminToken = signTokenFor(admin);
    userToken = signTokenFor(fan);

    const ind = makeDoc(stores.teams, { name: 'India', shortName: 'IND', country: 'India' });
    const aus = makeDoc(stores.teams, { name: 'Australia', shortName: 'AUS', country: 'Australia' });
    const eng = makeDoc(stores.teams, { name: 'England', shortName: 'ENG', country: 'England' });
    await Promise.all([ind.save(), aus.save(), eng.save()]);

    const kohli = makeDoc(stores.players, { fullName: 'Virat Kohli', shortName: 'V Kohli', team: ind._id, role: 'BATTER' });
    const rohit = makeDoc(stores.players, { fullName: 'Rohit Sharma', shortName: 'R Sharma', team: ind._id, role: 'BATTER' });
    const cummins = makeDoc(stores.players, { fullName: 'Pat Cummins', shortName: 'P Cummins', team: aus._id, role: 'BOWLER' });
    await Promise.all([kohli.save(), rohit.save(), cummins.save()]);
    kohliId = kohli._id;
    rohitId = rohit._id;
    cumminsId = cummins._id;

    const match1 = makeDoc(stores.matches, {
      title: 'IND vs AUS Live',
      shortTitle: 'IND vs AUS',
      format: 'T20',
      teamA: ind._id,
      teamB: aus._id,
      venue: 'MCG',
      status: 'LIVE',
      currentInnings: 1,
      nextSequenceNumber: 0,
    });
    const match2 = makeDoc(stores.matches, {
      title: 'AUS vs ENG Live',
      shortTitle: 'AUS vs ENG',
      format: 'T20',
      teamA: aus._id,
      teamB: eng._id,
      venue: 'SCG',
      status: 'LIVE',
      currentInnings: 1,
      nextSequenceNumber: 0,
    });
    await Promise.all([match1.save(), match2.save()]);
    match1Id = match1._id;
    match2Id = match2._id;

    const innings1 = makeDoc(stores.innings, {
      match: match1Id,
      inningsNumber: 1,
      battingTeam: ind._id,
      bowlingTeam: aus._id,
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      extras: 0,
      extrasBreakdown: { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalty: 0 },
      fallOfWickets: [],
      inningsStatus: 'IN_PROGRESS',
    });
    await innings1.save();
    innings1Id = innings1._id;

    handle = await startServer({
      port: 0,
      expressApp: app,
      wsOptions: { clientUrl: ALLOWED_ORIGIN, pollIntervalMs: 100 },
    });
  });

  afterEach(async () => {
    for (const c of openClients) {
      if (c.readyState === WebSocket.OPEN || c.readyState === WebSocket.CONNECTING) {
        c.terminate();
      }
    }
    if (handle) {
      await shutdownServer(handle, 'TEST_CLEANUP');
      handle = null;
    }
  });

  it('connects with valid origin, handles PING/PONG, rejects invalid origins, and rejects JWT query params', async () => {
    const { ws, messages } = await connectWsClient(handle.port);
    openClients.push(ws);
    expect(handle.wsEngine.metrics.connectedClients).toBe(1);

    ws.send(JSON.stringify({ type: 'PING' }));
    await waitForCondition(() => messages.some((m) => m.type === 'PONG'));
    expect(messages[0].version).toBe(1);

    await expect(
      connectWsClient(handle.port, { origin: 'https://malicious.example' })
    ).rejects.toThrow();
    expect(handle.wsEngine.metrics.rejectedOrigins).toBeGreaterThanOrEqual(1);

    await expect(
      connectWsClient(handle.port, { query: `token=${adminToken}` })
    ).rejects.toThrow();
  });

  it('enforces short-lived single-use WS tickets, rejects malformed messages, and rejects unauthenticated ticket requests', async () => {
    const unauth = await request(app).post('/api/auth/ws-ticket');
    expect(unauth.status).toBe(401);

    const ticketRes = await request(app)
      .post('/api/auth/ws-ticket')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ticketRes.status).toBe(201);
    const { ticket } = ticketRes.body;

    // First use succeeds
    const { ws, messages } = await connectWsClient(handle.port, {
      query: `ticket=${encodeURIComponent(ticket)}`,
    });
    openClients.push(ws);

    // Reusing single-use ticket fails
    await expect(
      connectWsClient(handle.port, {
        query: `ticket=${encodeURIComponent(ticket)}`,
      })
    ).rejects.toThrow();

    // Malformed & unauthorized broadcast messages get structured ERROR, never broadcast
    ws.send('{invalid-json');
    ws.send(JSON.stringify({ type: 'BALL_RECORDED', payload: { hacked: true } }));
    await waitForCondition(() => messages.filter((m) => m.type === 'ERROR').length >= 2);
  });

  it('rejects unknown match subscriptions and supports subscribe, unsubscribe, room isolation, and multi-client fan-out', async () => {
    const fakeMatchId = newObjectId();
    const c1 = await connectWsClient(handle.port);
    const c2 = await connectWsClient(handle.port);
    const c3 = await connectWsClient(handle.port);
    openClients.push(c1.ws, c2.ws, c3.ws);

    // Unknown match -> ERROR
    c1.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: fakeMatchId }));
    await waitForCondition(() => c1.messages.some((m) => m.type === 'ERROR'));

    // Subscribe c1 & c2 to match1, c3 to match2
    c1.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: match1Id }));
    c2.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: match1Id }));
    c3.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: match2Id }));

    await waitForCondition(
      () =>
        c1.messages.some((m) => m.type === 'MATCH_SNAPSHOT') &&
        c2.messages.some((m) => m.type === 'MATCH_SNAPSHOT') &&
        c3.messages.some((m) => m.type === 'MATCH_SNAPSHOT')
    );

    // Unauthenticated USER cannot score balls
    const denied = await request(app)
      .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 4 });
    expect(denied.status).toBe(403);

    // Admin records a ball -> both c1 and c2 receive BALL_RECORDED, c3 stays isolated!
    const scored = await request(app)
      .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 4 });
    expect(scored.status).toBe(201);

    await waitForCondition(
      () =>
        c1.messages.some((m) => m.type === 'BALL_RECORDED') &&
        c2.messages.some((m) => m.type === 'BALL_RECORDED')
    );
    expect(c3.messages.some((m) => m.type === 'BALL_RECORDED')).toBe(false);

    // Unsubscribe c2 -> subsequent ball reaches c1 only
    c2.ws.send(JSON.stringify({ type: 'UNSUBSCRIBE_MATCH', matchId: match1Id }));
    await waitForCondition(() => c2.messages.some((m) => m.type === 'UNSUBSCRIBED'));

    await request(app)
      .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 6 });

    await waitForCondition(
      () => c1.messages.filter((m) => m.type === 'BALL_RECORDED').length === 2
    );
    expect(c2.messages.filter((m) => m.type === 'BALL_RECORDED').length).toBe(1);

    // Disconnected client cleanup
    c2.ws.close();
    await waitForCondition(() => handle.wsEngine.metrics.connectedClients === 2);
  });

  it('publishes only after DB commit, retries failed outbox writes preserving order, and handles duplicates', async () => {
    const c1 = await connectWsClient(handle.port);
    openClients.push(c1.ws);
    c1.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: match1Id }));
    await waitForCondition(() => c1.messages.some((m) => m.type === 'SUBSCRIBED'));

    // Rolled-back transaction MUST NOT emit any WebSocket event
    failNextAuditInsert = true;
    const failed = await request(app)
      .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 4 });
    expect(failed.status).toBe(500);
    await new Promise((r) => setTimeout(r, 80));
    expect(c1.messages.some((m) => m.type === 'BALL_RECORDED')).toBe(false);
    expect(stores.outbox.size).toBe(0);

    // Outbox retry & strict per-match ordering unit verification
    const emitted = [];
    let failFirst = true;
    const customPublisher = createOutboxPublisher({
      publishEventFn: async (env) => {
        if (failFirst && env.sequenceNumber === 1) {
          failFirst = false;
          throw new Error('Transient fan-out failure');
        }
        emitted.push(env.sequenceNumber);
      },
    });

    const ev1 = makeDoc(stores.outbox, {
      eventId: 'evt-1',
      matchId: match1Id,
      sequenceNumber: 1,
      eventType: 'BALL_RECORDED',
      payload: { runs: 1 },
      status: 'PENDING',
      retryCount: 0,
    });
    const ev2 = makeDoc(stores.outbox, {
      eventId: 'evt-2',
      matchId: match1Id,
      sequenceNumber: 2,
      eventType: 'BALL_RECORDED',
      payload: { runs: 4 },
      status: 'PENDING',
      retryCount: 0,
    });
    await Promise.all([ev1.save(), ev2.save()]);

    // First pass: seq 1 fails, MUST block seq 2 from jumping ahead
    await customPublisher.processOnce();
    expect(emitted).toEqual([]);
    expect(stores.outbox.get(ev1._id).retryCount).toBe(1);
    expect(stores.outbox.get(ev1._id).status).toBe('PENDING');
    expect(stores.outbox.get(ev2._id).status).toBe('PENDING');

    // Retry pass: publishes seq 1 then seq 2 in exact order, and deduplicates subsequent sweep
    await customPublisher.processOnce();
    expect(emitted).toEqual([1, 2]);
    await customPublisher.processOnce();
    expect(emitted).toEqual([1, 2]);
    await customPublisher.stop();
  });

  it('replays missed events on reconnect, falls back to snapshot on gaps, and avoids replay/live races', async () => {
    // Admin records 2 deliveries cleanly
    for (const runs of [1, 4]) {
      await request(app)
        .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: runs });
    }
    await waitForCondition(() =>
      Array.from(stores.outbox.values()).every((e) => e.status === 'PUBLISHED')
    );

    // Client reconnects with lastSequenceNumber = 1 -> receives REPLAY_STARTED, seq 2, REPLAY_COMPLETED
    const reconnectClient = await connectWsClient(handle.port);
    openClients.push(reconnectClient.ws);
    reconnectClient.ws.send(
      JSON.stringify({
        type: 'SUBSCRIBE_MATCH',
        matchId: match1Id,
        lastSequenceNumber: 1,
      })
    );
    await waitForCondition(() =>
      reconnectClient.messages.some((m) => m.type === 'SUBSCRIBED')
    );
    const replayedBalls = reconnectClient.messages.filter(
      (m) => m.type === 'BALL_RECORDED'
    );
    expect(replayedBalls.map((b) => b.sequenceNumber)).toEqual([2]);
    expect(
      reconnectClient.messages.some((m) => m.type === 'REPLAY_STARTED')
    ).toBe(true);
    expect(
      reconnectClient.messages.some((m) => m.type === 'REPLAY_COMPLETED')
    ).toBe(true);

    // Simulate race: delay Outbox replay lookup while recording ball #3 right in the middle!
    matchLookupDelayMs = 60;
    const raceClient = await connectWsClient(handle.port);
    openClients.push(raceClient.ws);
    raceClient.ws.send(
      JSON.stringify({
        type: 'SUBSCRIBE_MATCH',
        matchId: match1Id,
        lastSequenceNumber: 1,
      })
    );

    await new Promise((r) => setTimeout(r, 20));
    await request(app)
      .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 6 });

    await waitForCondition(
      () =>
        raceClient.messages.filter((m) => m.type === 'BALL_RECORDED').length === 2
    );
    expect(
      raceClient.messages
        .filter((m) => m.type === 'BALL_RECORDED')
        .map((m) => m.sequenceNumber)
    ).toEqual([2, 3]);

    // Simulate sequence gap (delete seq 2 from outbox) -> requesting from 1 falls back to MATCH_SNAPSHOT cleanly
    matchLookupDelayMs = 0;
    const seq2Entry = Array.from(stores.outbox.values()).find(
      (e) => e.sequenceNumber === 2
    );
    stores.outbox.delete(seq2Entry._id);

    const gapClient = await connectWsClient(handle.port);
    openClients.push(gapClient.ws);
    gapClient.ws.send(
      JSON.stringify({
        type: 'SUBSCRIBE_MATCH',
        matchId: match1Id,
        lastSequenceNumber: 1,
      })
    );
    await waitForCondition(() =>
      gapClient.messages.some((m) => m.type === 'MATCH_SNAPSHOT')
    );
    const snapshot = gapClient.messages.find((m) => m.type === 'MATCH_SNAPSHOT');
    expect(snapshot.sequenceNumber).toBe(3);
    expect(snapshot.payload.snapshotReason).toBe('HISTORY_UNAVAILABLE');
  });
});
