import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-phase6-jwt-secret';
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
  rounds: new Map(),
  predictions: new Map(),
  settlements: new Map(),
};

let failNextPredictionSave = false;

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
    if (
      val &&
      typeof val === 'object' &&
      !(val instanceof RegExp) &&
      !(val instanceof Date)
    ) {
      if ('$ne' in val) {
        if (val.$ne === true && item[key] === true) return false;
        if (val.$ne !== true && String(item[key]) === String(val.$ne)) return false;
        continue;
      }
      if ('$gt' in val || '$lte' in val) {
        const av =
          item[key] instanceof Date
            ? item[key].getTime()
            : typeof item[key] === 'string' && !Number.isFinite(Number(item[key]))
              ? new Date(item[key]).getTime()
              : Number(item[key]);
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

function buildQuery(items, single = false, storeHint = null) {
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
    then(resolve, reject) {
      try {
        const hydrated = items.map((doc) => {
          const clone =
            typeof doc.toObject === 'function'
              ? makeDoc(storeHint || stores.matches, doc.toObject())
              : { ...doc };
          for (const field of populateSpecs) {
            const val = clone[field];
            if (!val) continue;
            const idStr = String(val._id || val);
            if (
              ['teamA', 'teamB', 'tossWinner', 'winner', 'battingTeam', 'bowlingTeam'].includes(
                field
              )
            ) {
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
            } else if (field === 'round') {
              const r = stores.rounds.get(idStr);
              if (r) clone[field] = r.toObject();
            } else if (field === 'match') {
              const m = stores.matches.get(idStr);
              if (m) clone[field] = m.toObject();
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
  connectDatabase: vi.fn(async () => ({
    connected: true,
    status: 'connected',
    message: 'Mock DB connected',
  })),
  disconnectDatabase: vi.fn(async () => {}),
}));

vi.mock('../src/models/User.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    User: {
      findById(id) {
        const user = stores.users.get(String(id)) || null;
        return buildQuery(user ? [user] : [], true, stores.users);
      },
    },
  };
});

vi.mock('../src/models/Team.js', () => ({
  Team: {
    findById(id) {
      const item = stores.teams.get(String(id));
      return buildQuery(item ? [item] : [], true, stores.teams);
    },
  },
}));

vi.mock('../src/models/Player.js', () => ({
  Player: {
    find(query = {}) {
      const matched = Array.from(stores.players.values()).filter((p) =>
        matchCriteria(p, query)
      );
      return buildQuery(matched, false, stores.players);
    },
  },
}));

vi.mock('../src/models/Match.js', () => ({
  Match: {
    findById(id) {
      const item = stores.matches.get(String(id));
      return buildQuery(item ? [item] : [], true, stores.matches);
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
      if (update?.$set) Object.assign(target, update.$set);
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
        return buildQuery(item ? [item] : [], true, stores.innings);
      },
      findOne(query = {}) {
        const matched = Array.from(stores.innings.values()).filter((i) =>
          matchCriteria(i, query)
        );
        return buildQuery(matched, true, stores.innings);
      },
      find(query = {}) {
        const matched = Array.from(stores.innings.values()).filter((i) =>
          matchCriteria(i, query)
        );
        return buildQuery(matched, false, stores.innings);
      },
      async create(docs) {
        const arr = Array.isArray(docs) ? docs : [docs];
        const created = [];
        for (const payload of arr) {
          const doc = makeDoc(stores.innings, payload);
          await doc.save();
          created.push(doc);
        }
        return Array.isArray(docs) ? created : created[0];
      },
      async updateOne(query, update) {
        const target = Array.from(stores.innings.values()).find((i) =>
          matchCriteria(i, query)
        );
        if (!target) return { modifiedCount: 0 };
        if (update?.$set) Object.assign(target, update.$set);
        await target.save();
        return { modifiedCount: 1 };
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
      return buildQuery(matched, true, stores.balls);
    },
    find(query = {}) {
      const matched = Array.from(stores.balls.values()).filter((b) =>
        matchCriteria(b, query)
      );
      return buildQuery(matched, false, stores.balls);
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
      return buildQuery(matched, false, stores.outbox);
    },
    findOne(query = {}) {
      const matched = Array.from(stores.outbox.values()).filter((e) =>
        matchCriteria(e, query)
      );
      return buildQuery(matched, true, stores.outbox);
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

vi.mock('../src/models/PredictionRound.js', () => ({
  PredictionRound: {
    findById(id) {
      const item = stores.rounds.get(String(id));
      return buildQuery(item ? [item] : [], true, stores.rounds);
    },
    findOne: vi.fn((query = {}) => {
      const matched = Array.from(stores.rounds.values()).filter((r) =>
        matchCriteria(r, query)
      );
      return buildQuery(matched, true, stores.rounds);
    }),
    find(query = {}) {
      const matched = Array.from(stores.rounds.values()).filter((r) =>
        matchCriteria(r, query)
      );
      return buildQuery(matched, false, stores.rounds);
    },
    async findOneAndUpdate(query, update) {
      const target = Array.from(stores.rounds.values()).find((r) =>
        matchCriteria(r, query)
      );
      if (!target) return null;
      if (update?.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          target[k] = (Number(target[k]) || 0) + Number(delta);
        }
      }
      if (update?.$set) Object.assign(target, update.$set);
      await target.save();
      return target;
    },
    async create(docs) {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        for (const ex of stores.rounds.values()) {
          if (
            String(ex.match) === String(payload.match) &&
            String(ex.innings) === String(payload.innings) &&
            Number(ex.overNumber) === Number(payload.overNumber)
          ) {
            const err = new Error('Duplicate prediction round');
            err.code = 11000;
            throw err;
          }
        }
        const doc = makeDoc(stores.rounds, {
          options: [
            { id: '0_5', label: '0–5 Runs', minRuns: 0, maxRuns: 5 },
            { id: '6_10', label: '6–10 Runs', minRuns: 6, maxRuns: 10 },
            { id: '11_PLUS', label: '11+ Runs', minRuns: 11, maxRuns: null },
          ],
          ...payload,
        });
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

vi.mock('../src/models/Prediction.js', () => ({
  Prediction: {
    findOne(query = {}) {
      const matched = Array.from(stores.predictions.values()).filter((p) =>
        matchCriteria(p, query)
      );
      return buildQuery(matched, true, stores.predictions);
    },
    find(query = {}) {
      const matched = Array.from(stores.predictions.values()).filter((p) =>
        matchCriteria(p, query)
      );
      return buildQuery(matched, false, stores.predictions);
    },
    async countDocuments(query = {}) {
      return Array.from(stores.predictions.values()).filter((p) =>
        matchCriteria(p, query)
      ).length;
    },
    async create(docs) {
      if (failNextPredictionSave) {
        failNextPredictionSave = false;
        throw new Error('Simulated prediction rollback failure');
      }
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        for (const ex of stores.predictions.values()) {
          if (
            String(ex.user) === String(payload.user) &&
            String(ex.round) === String(payload.round)
          ) {
            const err = new Error('Duplicate prediction');
            err.code = 11000;
            throw err;
          }
        }
        const doc = makeDoc(stores.predictions, payload);
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

vi.mock('../src/models/PredictionSettlement.js', () => ({
  PredictionSettlement: {
    find(query = {}) {
      const matched = Array.from(stores.settlements.values()).filter((s) =>
        matchCriteria(s, query)
      );
      return buildQuery(matched, false, stores.settlements);
    },
    async create(docs) {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        for (const ex of stores.settlements.values()) {
          if (
            String(ex.round) === String(payload.round) &&
            Number(ex.settlementVersion) === Number(payload.settlementVersion)
          ) {
            const err = new Error('Duplicate settlement version');
            err.code = 11000;
            throw err;
          }
        }
        const doc = makeDoc(stores.settlements, payload);
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

const { default: app } = await import('../src/app.js');
const { startServer, shutdownServer } = await import('../src/server.js');
const {
  computeOverMetricsFromBalls,
  computeUserStatsFromPredictions,
  reconcilePredictionAfterBallChange,
  settleRoundById,
} = await import('../src/services/predictionSettlementService.js');

function signToken(userDoc) {
  return jwt.sign(
    { sub: String(userDoc._id), role: userDoc.role },
    TEST_JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function connectWs(port) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
      headers: { Origin: ALLOWED_ORIGIN },
    });
    ws.on('message', (data) => messages.push(JSON.parse(data.toString('utf8'))));
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', reject);
  });
}

async function waitFor(predicate, timeoutMs = 2500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting for condition');
}

describe('Phase 6 Smart Cricket Prediction Engine', () => {
  let handle = null;
  let openClients = [];
  let adminToken;
  let userAToken;
  let userBToken;
  let userAId;
  let userBId;
  let matchId;
  let inningsId;
  let indId;
  let ausId;
  let kohliId;
  let rohitId;
  let cumminsId;

  beforeAll(() => {
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    vi.spyOn(mongoose, 'startSession').mockImplementation(async () => ({
      async withTransaction(fn) {
        const snaps = Object.fromEntries(
          Object.entries(stores).map(([k, m]) => [k, cloneStoreValues(m)])
        );
        try {
          return await fn();
        } catch (err) {
          for (const [k, snap] of Object.entries(snaps)) {
            stores[k] = snap;
          }
          throw err;
        }
      },
      async endSession() {},
    }));
  });

  beforeEach(async () => {
    failNextPredictionSave = false;
    openClients = [];
    Object.values(stores).forEach((m) => m.clear());

    const admin = makeDoc(stores.users, {
      name: 'Admin',
      username: 'admin_p6',
      email: 'admin@krikbuzz.live',
      role: 'ADMIN',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    const userA = makeDoc(stores.users, {
      name: 'User A',
      username: 'user_a',
      email: 'a@krikbuzz.live',
      role: 'USER',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    const userB = makeDoc(stores.users, {
      name: 'User B',
      username: 'user_b',
      email: 'b@krikbuzz.live',
      role: 'USER',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    await Promise.all([admin.save(), userA.save(), userB.save()]);
    adminToken = signToken(admin);
    userAToken = signToken(userA);
    userBToken = signToken(userB);
    userAId = userA._id;
    userBId = userB._id;

    const ind = makeDoc(stores.teams, { name: 'India', shortName: 'IND', country: 'India' });
    const aus = makeDoc(stores.teams, { name: 'Australia', shortName: 'AUS', country: 'Australia' });
    await Promise.all([ind.save(), aus.save()]);
    indId = ind._id;
    ausId = aus._id;

    const kohli = makeDoc(stores.players, { fullName: 'Virat Kohli', shortName: 'V Kohli', team: indId, role: 'BATTER' });
    const rohit = makeDoc(stores.players, { fullName: 'Rohit Sharma', shortName: 'R Sharma', team: indId, role: 'BATTER' });
    const cummins = makeDoc(stores.players, { fullName: 'Pat Cummins', shortName: 'P Cummins', team: ausId, role: 'BOWLER' });
    await Promise.all([kohli.save(), rohit.save(), cummins.save()]);
    kohliId = kohli._id;
    rohitId = rohit._id;
    cumminsId = cummins._id;

    const match = makeDoc(stores.matches, {
      title: 'IND vs AUS Live',
      shortTitle: 'IND vs AUS',
      format: 'T20',
      teamA: indId,
      teamB: ausId,
      venue: 'MCG',
      status: 'LIVE',
      currentInnings: 0,
      nextSequenceNumber: 0,
    });
    await match.save();
    matchId = match._id;

    const inningsRes = await request(app)
      .post(`/api/admin/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inningsNumber: 1,
        battingTeam: indId,
        bowlingTeam: ausId,
        inningsStatus: 'IN_PROGRESS',
      });
    inningsId = inningsRes.body.innings._id;

    handle = await startServer({
      port: 0,
      expressApp: app,
      wsOptions: { clientUrl: ALLOWED_ORIGIN, pollIntervalMs: 80 },
    });
  });

  afterEach(async () => {
    for (const c of openClients) {
      if (c.readyState === WebSocket.OPEN || c.readyState === WebSocket.CONNECTING) {
        c.terminate();
      }
    }
    if (handle) {
      await shutdownServer(handle, 'TEST_DONE');
      handle = null;
    }
  });

  it('auto-opens round 1, prevents duplicate round creation, validates buckets/auth, supports edit-before-lock, and blocks admin routes for USER', async () => {
    // Active round auto-created when innings entered IN_PROGRESS
    const activeRes = await request(app).get(`/api/predictions/matches/${matchId}/active`);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.rounds).toHaveLength(1);
    expect(activeRes.body.rounds[0].overNumber).toBe(1);
    const round1Id = activeRes.body.rounds[0].id;

    // Duplicate manual round creation rejected (409)
    const dupRound = await request(app)
      .post('/api/admin/predictions/rounds')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ matchId, inningsId, overNumber: 1 });
    expect(dupRound.status).toBe(409);

    // USER denied on admin prediction routes
    const userAdminTry = await request(app)
      .post(`/api/admin/predictions/rounds/${round1Id}/lock`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(userAdminTry.status).toBe(403);

    // Unauthenticated rejected (401)
    const unauth = await request(app)
      .post(`/api/predictions/rounds/${round1Id}/submit`)
      .send({ selectedBucket: '0_5' });
    expect(unauth.status).toBe(401);

    // Invalid bucket rejected (400)
    const badBucket = await request(app)
      .post(`/api/predictions/rounds/${round1Id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '99_PLUS' });
    expect(badBucket.status).toBe(400);

    // Valid submit (POST) -> 201, duplicate POST -> 409, PUT edit before lock -> 200
    const subA = await request(app)
      .post(`/api/predictions/rounds/${round1Id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '0_5' });
    expect(subA.status).toBe(201);
    expect(stores.rounds.get(round1Id).totalParticipants).toBe(1);

    const dupPost = await request(app)
      .post(`/api/predictions/rounds/${round1Id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '11_PLUS' });
    expect(dupPost.status).toBe(409);

    const editA = await request(app)
      .put(`/api/predictions/rounds/${round1Id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '6_10' });
    expect(editA.status).toBe(200);
    expect(editA.body.prediction.selectedBucket).toBe('6_10');
    expect(stores.rounds.get(round1Id).totalParticipants).toBe(1);

    // Concurrent duplicate submits by User B respect unique user+round constraint
    const [b1, b2] = await Promise.all([
      request(app)
        .post(`/api/predictions/rounds/${round1Id}/submit`)
        .set('Authorization', `Bearer ${userBToken}`)
        .send({ selectedBucket: '11_PLUS' }),
      request(app)
        .post(`/api/predictions/rounds/${round1Id}/submit`)
        .set('Authorization', `Bearer ${userBToken}`)
        .send({ selectedBucket: '11_PLUS' }),
    ]);
    expect([b1.status, b2.status].sort()).toEqual([201, 409]);

    // Lock round on first delivery of Over 1 (even a wide) -> edit & late submission rejected (409)
    await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${inningsId}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: kohliId,
        nonStriker: rohitId,
        bowler: cumminsId,
        extraType: 'WIDE',
        batterRuns: 0,
        extras: 1,
      });

    expect(stores.rounds.get(round1Id).status).toBe('LOCKED');

    const editAfterLock = await request(app)
      .put(`/api/predictions/rounds/${round1Id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '0_5' });
    expect(editAfterLock.status).toBe(409);

    // Late submission after server timestamp expiration -> rejected & locked cleanly
    const round2 = Array.from(stores.rounds.values()).find((r) => r.overNumber === 2);
    expect(round2).toBeDefined();
    round2.locksAt = new Date(Date.now() - 5000).toISOString();
    await round2.save();

    const lateSub = await request(app)
      .post(`/api/predictions/rounds/${round2._id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '0_5' });
    expect(lateSub.status).toBe(409);
    expect(stores.rounds.get(round2._id).status).toBe('LOCKED');
  });

  it('settles over runs including all extras, awards points once idempotently, updates streaks & accuracy, and streams post-commit WS events with reconnect replay', async () => {
    const client = await connectWs(handle.port);
    openClients.push(client.ws);
    client.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId }));
    await waitFor(() => client.messages.some((m) => m.type === 'SUBSCRIBED'));

    const round1 = Array.from(stores.rounds.values()).find((r) => r.overNumber === 1);
    await request(app)
      .post(`/api/predictions/rounds/${round1._id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '6_10' });
    await request(app)
      .post(`/api/predictions/rounds/${round1._id}/submit`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ selectedBucket: '0_5' });

    // Over 1 deliveries:
    // 1) Wide (+1) [not legal], 2) No-ball + 2 (+3) [not legal], 3) Leg-bye (+1) [legal 1],
    // 4-7) 4 dots [legal 2,3,4,5], 8) Bye (+2) [legal 6 -> completes Over 1!]
    // Total runs in Over 1 = 1 + 3 + 1 + 0 + 0 + 0 + 0 + 2 = 7 runs -> bucket '6_10'!
    const over1Deliveries = [
      { extraType: 'WIDE', batterRuns: 0, extras: 1 },
      { extraType: 'NO_BALL', batterRuns: 2, extras: 1 },
      { extraType: 'LEG_BYE', batterRuns: 0, extras: 1 },
      { extraType: 'NONE', batterRuns: 0 },
      { extraType: 'NONE', batterRuns: 0 },
      { extraType: 'NONE', batterRuns: 0 },
      { extraType: 'NONE', batterRuns: 0 },
      { extraType: 'BYE', batterRuns: 0, extras: 2 },
    ];

    for (const d of over1Deliveries) {
      const r = await request(app)
        .post(`/api/admin/matches/${matchId}/innings/${inningsId}/balls`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, ...d });
      expect(r.status).toBe(201);
    }

    const metricsCheck = computeOverMetricsFromBalls(
      Array.from(stores.balls.values()),
      1
    );
    expect(metricsCheck.legalBalls).toBe(6);
    expect(metricsCheck.totalDeliveries).toBe(8);
    expect(metricsCheck.actualRuns).toBe(7);

    // Round 1 automatically settled! User A (+10, streak 1), User B (0, streak 0)
    const settledRound = stores.rounds.get(round1._id);
    expect(settledRound.status).toBe('SETTLED');
    expect(settledRound.actualRuns).toBe(7);
    expect(settledRound.actualBucket).toBe('6_10');

    const statsA = await request(app)
      .get('/api/predictions/me/stats')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(statsA.body.stats).toMatchObject({
      points: 10,
      totalPredictions: 1,
      correctPredictions: 1,
      accuracyPercentage: 100,
      currentStreak: 1,
      longestStreak: 1,
    });

    const statsB = await request(app)
      .get('/api/predictions/me/stats')
      .set('Authorization', `Bearer ${userBToken}`);
    expect(statsB.body.stats).toMatchObject({
      points: 3, // Adjacent bucket ('0_5' next to '6_10') awards 3 pts
      accuracyPercentage: 0,
      currentStreak: 0,
    });

    // Zero-predictions user accuracy check (no division by zero)
    const emptyStats = computeUserStatsFromPredictions([]);
    expect(emptyStats.accuracyPercentage).toBe(0);

    // Idempotent duplicate settlement attempt must NOT double-award points
    const dupSettle = await request(app)
      .post(`/api/admin/predictions/rounds/${round1._id}/settle`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dupSettle.status).toBe(200);
    expect(dupSettle.body.skipped).toBe(true);
    expect(stores.users.get(userAId).points).toBe(10);

    // WebSocket received PREDICTION_SETTLED + private prediction not leaked!
    await waitFor(() =>
      client.messages.some((m) => m.type === 'PREDICTION_SETTLED')
    );
    const settledWs = client.messages.find((m) => m.type === 'PREDICTION_SETTLED');
    expect(settledWs.payload.actualBucket).toBe('6_10');
    expect(settledWs.payload.predictions).toBeUndefined();

    // Disconnect & reconnect recovery recovers prediction events
    const lastSeq = settledWs.sequenceNumber;
    const round2 = Array.from(stores.rounds.values()).find((r) => r.overNumber === 2);
    await request(app)
      .post(`/api/predictions/rounds/${round2._id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '0_5' });

    const reconnected = await connectWs(handle.port);
    openClients.push(reconnected.ws);
    reconnected.ws.send(
      JSON.stringify({
        type: 'SUBSCRIBE_MATCH',
        matchId,
        lastSequenceNumber: lastSeq,
      })
    );
    await waitFor(() =>
      reconnected.messages.some((m) => m.type === 'PREDICTION_SUBMITTED')
    );
  });

  it('reverses settlement on undo without double reversal, handles run corrections, and cancels incomplete rounds when innings ends early', async () => {
    const round1 = Array.from(stores.rounds.values()).find((r) => r.overNumber === 1);
    await request(app)
      .post(`/api/predictions/rounds/${round1._id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '0_5' });

    // Complete Over 1 with 4 runs (0_5 wins!)
    for (const runs of [1, 1, 1, 1, 0, 0]) {
      await request(app)
        .post(`/api/admin/matches/${matchId}/innings/${inningsId}/balls`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: runs });
    }
    expect(stores.rounds.get(round1._id).status).toBe('SETTLED');
    expect(stores.users.get(userAId).points).toBe(10);
    expect(stores.users.get(userAId).predictionStreak).toBe(1);

    // Undo 6th ball -> over drops to 5 legal balls -> settlement reverses cleanly!
    const undoRes = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${inningsId}/undo-last-ball`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Ball call corrected' });
    expect(undoRes.status).toBe(200);
    expect(stores.rounds.get(round1._id).status).toBe('LOCKED');
    expect(stores.users.get(userAId).points).toBe(0);
    expect(stores.users.get(userAId).predictionStreak).toBe(0);

    // Repeated reconcile does not reverse points twice
    await reconcilePredictionAfterBallChange({
      matchId,
      inningsId,
      affectedBallOverIndex: 0,
      reason: 'Duplicate reconcile check',
    });
    expect(stores.users.get(userAId).points).toBe(0);

    // Re-complete 6th ball with SIX (total 4 + 6 = 10 -> bucket '6_10' -> User A '0_5' loses!)
    await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${inningsId}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 6 });

    expect(stores.rounds.get(round1._id).actualRuns).toBe(10);
    expect(stores.rounds.get(round1._id).actualBucket).toBe('6_10');
    expect(stores.users.get(userAId).points).toBe(3); // Adjacent bucket ('0_5' vs '6_10') awards 3 pts
    expect(stores.users.get(userAId).predictionStreak).toBe(0);

    // Direct correction changing Over 1 ball back to 0 runs -> reverses loss & awards +10 cleanly!
    const sixthBall = Array.from(stores.balls.values())
      .filter((b) => !b.isUndone && b.overNumber === 0)
      .at(-1);
    sixthBall.batterRuns = 0;
    sixthBall.totalRuns = 0;
    await sixthBall.save();

    await reconcilePredictionAfterBallChange({
      matchId,
      inningsId,
      affectedBallOverIndex: 0,
      reason: 'Post-settlement scoring correction to 4 runs',
    });
    expect(stores.rounds.get(round1._id).actualBucket).toBe('0_5');
    expect(stores.users.get(userAId).points).toBe(10);
    expect(stores.users.get(userAId).predictionStreak).toBe(1);
    expect(stores.settlements.size).toBeGreaterThanOrEqual(3);

    // Over 2 opened; user submits prediction on Round 2, then innings ends early -> Round 2 cancelled, prediction VOID, streak UNCHANGED (still 1)!
    const round2 = Array.from(stores.rounds.values()).find((r) => r.overNumber === 2);
    await request(app)
      .post(`/api/predictions/rounds/${round2._id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '6_10' });

    const endInnings = await request(app)
      .patch(`/api/admin/innings/${inningsId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsStatus: 'COMPLETED' });
    expect(endInnings.status).toBe(200);

    expect(stores.rounds.get(round2._id).status).toBe('CANCELLED');
    const voidedPred = Array.from(stores.predictions.values()).find(
      (p) => String(p.round) === String(round2._id) && String(p.user) === String(userAId)
    );
    expect(voidedPred.status).toBe('VOID');
    expect(voidedPred.pointsAwarded).toBe(0);
    expect(stores.users.get(userAId).predictionStreak).toBe(1);
    expect(stores.users.get(userAId).points).toBe(10);
  });
});
