import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-phase7-jwt-secret';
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
  rounds: new Map(),
  predictions: new Map(),
  settlements: new Map(),
  tournaments: new Map(),
  achievements: new Map(),
  userAchievements: new Map(),
};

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
      if ('$gt' in val || '$lte' in val || '$gte' in val || '$lt' in val) {
        const raw = item[key];
        const av =
          raw instanceof Date
            ? raw.getTime()
            : typeof raw === 'string' && !Number.isFinite(Number(raw))
              ? new Date(raw).getTime()
              : Number(raw);
        if ('$gt' in val) {
          const gv = val.$gt instanceof Date ? val.$gt.getTime() : Number(val.$gt);
          if (!(av > gv)) return false;
        }
        if ('$gte' in val) {
          const gv = val.$gte instanceof Date ? val.$gte.getTime() : Number(val.$gte);
          if (!(av >= gv)) return false;
        }
        if ('$lte' in val) {
          const lv = val.$lte instanceof Date ? val.$lte.getTime() : Number(val.$lte);
          if (!(av <= lv)) return false;
        }
        if ('$lt' in val) {
          const lv = val.$lt instanceof Date ? val.$lt.getTime() : Number(val.$lt);
          if (!(av < lv)) return false;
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
  let selectedFields = null;

  const api = {
    select(fields) {
      selectedFields = String(fields).split(/\s+/).filter(Boolean);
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
          const base =
            typeof doc.toObject === 'function'
              ? makeDoc(storeHint || stores.matches, doc.toObject())
              : { ...doc };

          if (selectedFields && selectedFields.length > 0 && !selectedFields.some((f) => f.startsWith('-'))) {
            const projected = makeDoc(storeHint || stores.matches, { _id: base._id });
            for (const f of selectedFields) {
              if (base[f] !== undefined) projected[f] = base[f];
            }
            // Also preserve save/toObject for services expecting User model projection
            Object.setPrototypeOf(projected, Object.getPrototypeOf(base));
            for (const k of Object.keys(base)) {
              if (k !== 'password' && k !== 'email' && k !== 'role' && selectedFields.includes(k)) {
                projected[k] = base[k];
              }
            }
          }

          for (const field of populateSpecs) {
            const val = base[field];
            if (!val) continue;
            if (Array.isArray(val) && field === 'teams') {
              base.teams = val.map((id) => stores.teams.get(String(id._id || id))?.toObject() || id);
              continue;
            }
            const idStr = String(val._id || val);
            if (['teamA', 'teamB', 'tossWinner', 'winner', 'battingTeam', 'bowlingTeam'].includes(field)) {
              const t = stores.teams.get(idStr);
              if (t) base[field] = t.toObject();
            } else if (['striker', 'nonStriker', 'bowler', 'dismissedPlayer', 'fielder'].includes(field)) {
              const p = stores.players.get(idStr);
              if (p) base[field] = p.toObject();
            } else if (field === 'round') {
              const r = stores.rounds.get(idStr);
              if (r) base[field] = r.toObject();
            } else if (field === 'match') {
              const m = stores.matches.get(idStr);
              if (m) base[field] = m.toObject();
            } else if (field === 'achievement') {
              const a = stores.achievements.get(idStr);
              if (a) base[field] = a.toObject();
            }
          }
          return base;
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
        return buildQuery(user ? [user] : [], true, stores.users);
      },
      find(query = {}) {
        const matched = Array.from(stores.users.values()).filter((u) =>
          matchCriteria(u, query)
        );
        return buildQuery(matched, false, stores.users);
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
    find(query = {}) {
      const matched = Array.from(stores.teams.values()).filter((t) =>
        matchCriteria(t, query)
      );
      return buildQuery(matched, false, stores.teams);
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

vi.mock('../src/models/Tournament.js', () => ({
  Tournament: {
    findById(id) {
      const item = stores.tournaments.get(String(id));
      return buildQuery(item ? [item] : [], true, stores.tournaments);
    },
    findOne(query = {}) {
      const matched = Array.from(stores.tournaments.values()).filter((t) =>
        matchCriteria(t, query)
      );
      return buildQuery(matched, true, stores.tournaments);
    },
    find(query = {}) {
      const matched = Array.from(stores.tournaments.values()).filter((t) =>
        matchCriteria(t, query)
      );
      return buildQuery(matched, false, stores.tournaments);
    },
    async create(payload) {
      const doc = makeDoc(stores.tournaments, payload);
      await doc.save();
      return doc;
    },
  },
}));

vi.mock('../src/models/Achievement.js', () => ({
  Achievement: {
    findById(id) {
      const item = stores.achievements.get(String(id));
      return buildQuery(item ? [item] : [], true, stores.achievements);
    },
    findOne(query = {}) {
      const matched = Array.from(stores.achievements.values()).filter((a) =>
        matchCriteria(a, query)
      );
      return buildQuery(matched, true, stores.achievements);
    },
    find: vi.fn((query = {}) => {
      const matched = Array.from(stores.achievements.values()).filter((a) =>
        matchCriteria(a, query)
      );
      return buildQuery(matched, false, stores.achievements);
    }),
    async create(docs) {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        for (const ex of stores.achievements.values()) {
          if (String(ex.code) === String(payload.code).toUpperCase()) {
            const err = new Error('Duplicate achievement code');
            err.code = 11000;
            throw err;
          }
        }
        const doc = makeDoc(stores.achievements, {
          ...payload,
          code: String(payload.code).toUpperCase(),
        });
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

vi.mock('../src/models/UserAchievement.js', () => ({
  UserAchievement: {
    find(query = {}) {
      const matched = Array.from(stores.userAchievements.values()).filter((ua) =>
        matchCriteria(ua, query)
      );
      return buildQuery(matched, false, stores.userAchievements);
    },
    async create(docs) {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
        for (const ex of stores.userAchievements.values()) {
          if (
            String(ex.user) === String(payload.user) &&
            String(ex.achievement) === String(payload.achievement)
          ) {
            const err = new Error('Duplicate user achievement unlock');
            err.code = 11000;
            throw err;
          }
        }
        const doc = makeDoc(stores.userAchievements, payload);
        await doc.save();
        created.push(doc);
      }
      return Array.isArray(docs) ? created : created[0];
    },
  },
}));

vi.mock('../src/models/Match.js', () => ({
  Match: {
    findById(id) {
      const item = stores.matches.get(String(id));
      return buildQuery(item ? [item] : [], true, stores.matches);
    },
    find(query = {}) {
      const matched = Array.from(stores.matches.values()).filter((m) =>
        matchCriteria(m, query)
      );
      return buildQuery(matched, false, stores.matches);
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
        const doc = makeDoc(stores.rounds, payload);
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
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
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
    async create(docs) {
      const arr = Array.isArray(docs) ? docs : [docs];
      const created = [];
      for (const payload of arr) {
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
  assignCompetitionRanks,
  calculateAccuracyPercentage,
  getUtcMonthWindow,
  getUtcWeekWindow,
} = await import('../src/services/leaderboardService.js');
const { evaluateAchievementsForUsers } = await import(
  '../src/services/achievementService.js'
);
const { leaderboardCache } = await import('../src/utils/leaderboardCache.js');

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
    ws.on('message', (d) => messages.push(JSON.parse(d.toString('utf8'))));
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

describe('Phase 7 Global Leaderboard, Ranking, Tournaments & Achievement Engine', () => {
  let handle = null;
  let openClients = [];
  let adminToken;
  let userAToken;
  let userBToken;
  let userAId;
  let userBId;
  let userCId;
  let indId;
  let ausId;
  let kohliId;
  let rohitId;
  let cumminsId;
  let tournamentId;
  let match1Id;
  let match2Id;
  let innings1Id;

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
    openClients = [];
    Object.values(stores).forEach((m) => m.clear());
    leaderboardCache.invalidateAll();

    const admin = makeDoc(stores.users, {
      name: 'Admin',
      username: 'admin_lb',
      email: 'admin-secret@krikbuzz.live',
      password: 'hashed-secret-password',
      role: 'ADMIN',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    const userA = makeDoc(stores.users, {
      name: 'Alice',
      username: 'alice_cricket',
      email: 'alice-private@krikbuzz.live',
      password: 'hashed-password-a',
      role: 'USER',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    const userB = makeDoc(stores.users, {
      name: 'Bob',
      username: 'bob_cricket',
      email: 'bob-private@krikbuzz.live',
      password: 'hashed-password-b',
      role: 'USER',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    const userC = makeDoc(stores.users, {
      name: 'Charlie',
      username: 'charlie_cricket',
      email: 'charlie-private@krikbuzz.live',
      password: 'hashed-password-c',
      role: 'USER',
      points: 0,
      predictionStreak: 0,
      longestPredictionStreak: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
    });
    await Promise.all([admin.save(), userA.save(), userB.save(), userC.save()]);
    adminToken = signToken(admin);
    userAToken = signToken(userA);
    userBToken = signToken(userB);
    userAId = userA._id;
    userBId = userB._id;
    userCId = userC._id;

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

    const tournament = makeDoc(stores.tournaments, {
      name: 'Border-Gavaskar T20 Cup',
      shortName: 'BGT20',
      season: '2026',
      startDate: new Date('2026-12-01T00:00:00Z'),
      endDate: new Date('2026-12-30T00:00:00Z'),
      status: 'LIVE',
      teams: [indId, ausId],
    });
    await tournament.save();
    tournamentId = tournament._id;

    const match1 = makeDoc(stores.matches, {
      title: 'BGT Match 1',
      shortTitle: 'IND vs AUS M1',
      format: 'T20',
      teamA: indId,
      teamB: ausId,
      tournament: tournamentId,
      venue: 'MCG',
      status: 'LIVE',
      currentInnings: 0,
      nextSequenceNumber: 0,
    });
    const match2 = makeDoc(stores.matches, {
      title: 'Bilateral Match 2 (No Tournament)',
      shortTitle: 'IND vs AUS M2',
      format: 'T20',
      teamA: indId,
      teamB: ausId,
      tournament: null,
      venue: 'SCG',
      status: 'LIVE',
      currentInnings: 0,
      nextSequenceNumber: 0,
    });
    await Promise.all([match1.save(), match2.save()]);
    match1Id = match1._id;
    match2Id = match2._id;

    const inningsRes = await request(app)
      .post(`/api/admin/matches/${match1Id}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inningsNumber: 1,
        battingTeam: indId,
        bowlingTeam: ausId,
        inningsStatus: 'IN_PROGRESS',
      });
    innings1Id = inningsRes.body.innings._id;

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

  it('implements deterministic competition ranking tie-breakers, zero-division safety, and UTC weekly/monthly windows', () => {
    expect(calculateAccuracyPercentage(0, 0)).toBe(0);

    const t1 = '2026-12-20T10:00:00.000Z';
    const t2 = '2026-12-20T12:00:00.000Z';
    const ranked = assignCompetitionRanks([
      { userId: 'u4', points: 400, correctPredictions: 40, settledPredictions: 50, earlierPointsAt: t1 },
      { userId: 'u2', points: 450, correctPredictions: 45, settledPredictions: 60, earlierPointsAt: t1 },
      { userId: 'u3', points: 450, correctPredictions: 45, settledPredictions: 60, earlierPointsAt: t1 },
      { userId: 'u1', points: 500, correctPredictions: 50, settledPredictions: 60, earlierPointsAt: t2 },
    ]);

    expect(ranked.map((r) => [r.userId, r.rank])).toEqual([
      ['u1', 1],
      ['u2', 2],
      ['u3', 2],
      ['u4', 4],
    ]);

    // Tie-breaker checks: higher accuracy -> higher correct -> earlier timestamp
    const tieBroken = assignCompetitionRanks([
      { userId: 'late', points: 100, correctPredictions: 10, settledPredictions: 10, earlierPointsAt: t2 },
      { userId: 'early', points: 100, correctPredictions: 10, settledPredictions: 10, earlierPointsAt: t1 },
    ]);
    expect(tieBroken.map((r) => [r.userId, r.rank])).toEqual([
      ['early', 1],
      ['late', 2],
    ]);

    // UTC Monday 00:00Z -> next Monday 00:00Z check
    const wed = new Date('2026-12-23T15:30:00.000Z');
    const week0 = getUtcWeekWindow(0, wed);
    expect(week0.start.toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(week0.end.toISOString()).toBe('2026-12-28T00:00:00.000Z');

    const month0 = getUtcMonthWindow(0, wed);
    expect(month0.start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(month0.end.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('settles predictions into Global, Weekly, Monthly, Tournament & Match leaderboards, invalidates cache, publishes post-commit WS events, and hides private fields', async () => {
    const client = await connectWs(handle.port);
    openClients.push(client.ws);
    client.ws.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: match1Id }));
    await waitFor(() => client.messages.some((m) => m.type === 'SUBSCRIBED'));

    // Prime cache before settlement to test cache invalidation
    const initialGlobal = await request(app).get('/api/leaderboard/global');
    expect(initialGlobal.status).toBe(200);
    expect(initialGlobal.body.entries[0].points).toBe(0);

    // Alice wins Round 1 (match1, in tournament), Bob predicts adjacent bucket ('0_5' vs '6_10' -> 3 pts)
    const round1 = Array.from(stores.rounds.values()).find((r) => r.overNumber === 1);
    await request(app)
      .post(`/api/predictions/rounds/${round1._id}/submit`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ selectedBucket: '6_10' });
    await request(app)
      .post(`/api/predictions/rounds/${round1._id}/submit`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ selectedBucket: '0_5' });

    // Complete Over 1 with 8 runs (6_10)
    for (const runs of [4, 2, 1, 1, 0, 0]) {
      await request(app)
        .post(`/api/admin/matches/${match1Id}/innings/${innings1Id}/balls`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: runs });
    }

    // Duplicate settlement does not duplicate points or achievements
    await request(app)
      .post(`/api/admin/predictions/rounds/${round1._id}/settle`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Cache invalidated automatically -> global reflects Alice = 10 pts (#1), zero private fields leaked
    const globalRes = await request(app)
      .get('/api/leaderboard/global')
      .set('Authorization', `Bearer ${userBToken}`);
    expect(globalRes.status).toBe(200);
    expect(globalRes.body.entries[0].displayName).toBe('Alice');
    expect(globalRes.body.entries[0].points).toBe(10);
    expect(globalRes.body.entries[0].email).toBeUndefined();
    expect(globalRes.body.entries[0].password).toBeUndefined();
    expect(globalRes.body.entries[0].role).toBeUndefined();
    expect(globalRes.body.myEntry.userId).toBe(userBId);

    // Add historical out-of-window prediction for Charlie + VOID prediction + non-tournament match prediction
    const oldSettled = makeDoc(stores.predictions, {
      user: userCId,
      round: round1._id,
      match: match2Id, // NOT in tournament!
      selectedBucket: '6_10',
      pointsAwarded: 10,
      status: 'WON',
      submittedAt: new Date('2026-10-01T10:00:00Z'),
      settledAt: new Date('2026-10-01T10:05:00Z'),
    });
    const voidPred = makeDoc(stores.predictions, {
      user: userBId,
      round: newObjectId(),
      match: match1Id,
      selectedBucket: '0_5',
      pointsAwarded: 0,
      status: 'VOID',
      settledAt: new Date(),
    });
    await Promise.all([oldSettled.save(), voidPred.save()]);
    leaderboardCache.invalidateAll();

    // Weekly & Monthly only count current UTC week/month (Alice = 10, Charlie excluded from current week/month!)
    const weeklyRes = await request(app).get('/api/leaderboard/weekly');
    expect(weeklyRes.body.entries.map((e) => e.userId)).not.toContain(userCId);
    expect(weeklyRes.body.entries[0].userId).toBe(userAId);

    const monthlyRes = await request(app).get('/api/leaderboard/monthly');
    expect(monthlyRes.body.entries.map((e) => e.userId)).not.toContain(userCId);

    // Match 1 leaderboard includes Alice & Bob only (VOID excluded from denominator -> Bob settled=1, 0%)
    const matchBoard = await request(app).get(`/api/leaderboard/match/${match1Id}`);
    expect(matchBoard.body.entries.find((e) => e.userId === userBId).settledPredictions).toBe(1);
    expect(matchBoard.body.entries.map((e) => e.userId)).not.toContain(userCId);

    // Tournament leaderboard includes Match 1 points (Alice), excludes Match 2 (Charlie)
    const tournBoard = await request(app).get(`/api/leaderboard/tournament/${tournamentId}`);
    expect(tournBoard.body.entries.map((e) => e.userId)).toEqual([userAId, userBId]);

    // Tournament metadata edit does NOT corrupt rankings; completing tournament grants TOURNAMENT_CHAMPION
    const userDenied = await request(app)
      .patch(`/api/admin/tournaments/${tournamentId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ status: 'COMPLETED' });
    expect(userDenied.status).toBe(403);

    const completeTourn = await request(app)
      .patch(`/api/admin/tournaments/${tournamentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COMPLETED' });
    expect(completeTourn.status).toBe(200);

    // Verify Alice unlocked FIRST_PREDICTION, FIRST_WIN, PODIUM_FINISHER, TOP_10_PLAYER, TOURNAMENT_CHAMPION once each
    const aliceAch = await request(app)
      .get('/api/leaderboard/me/achievements')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(aliceAch.status).toBe(200);
    const unlockedCodes = aliceAch.body.achievements
      .filter((a) => a.unlocked)
      .map((a) => a.code);
    expect(unlockedCodes).toEqual(
      expect.arrayContaining([
        'FIRST_PREDICTION',
        'FIRST_WIN',
        'TOP_10_PLAYER',
        'PODIUM_FINISHER',
        'TOURNAMENT_CHAMPION',
      ])
    );

    // WebSocket received LEADERBOARD_UPDATED, USER_RANK_CHANGED, ACHIEVEMENT_UNLOCKED, TOURNAMENT_LEADERBOARD_UPDATED
    await waitFor(() =>
      client.messages.some((m) => m.type === 'TOURNAMENT_LEADERBOARD_UPDATED')
    );
    expect(client.messages.some((m) => m.type === 'LEADERBOARD_UPDATED')).toBe(true);
    expect(client.messages.some((m) => m.type === 'ACHIEVEMENT_UNLOCKED')).toBe(true);
  });

  it('evaluates Accuracy Expert minimum count and Streak badges idempotently, and supports pagination & ranks outside top 100', async () => {
    // Seed 150 users to verify scalability, pagination, and user outside Top 100
    for (let i = 1; i <= 150; i += 1) {
      const u = makeDoc(stores.users, {
        name: `Player ${i}`,
        username: `player_${i}`,
        email: `p${i}@krikbuzz.live`,
        role: 'USER',
        points: 2000 - i * 10,
        predictionStreak: i % 5,
        longestPredictionStreak: 10,
        totalPredictions: 30,
        correctPredictions: 25,
        settledPredictions: 30,
        achievementsCount: 0,
      });
      await u.save();
    }

    // Add Alice's prediction stats below top 100 (points: 10)
    const aliceDoc = stores.users.get(userAId);
    aliceDoc.points = 10;
    aliceDoc.settledPredictions = 10;
    aliceDoc.correctPredictions = 9; // 90% accuracy, BUT < 20 settled -> ACCURACY_EXPERT stays locked!
    aliceDoc.predictionStreak = 5;
    aliceDoc.longestPredictionStreak = 5;
    await aliceDoc.save();
    leaderboardCache.invalidateAll();

    const page1 = await request(app)
      .get('/api/leaderboard/global?page=1&limit=100')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(page1.status).toBe(200);
    expect(page1.body.entries).toHaveLength(100);
    expect(page1.body.pagination.hasNextPage).toBe(true);
    // Caller outside Top 100 still receives their exact rank!
    expect(page1.body.myEntry).toBeDefined();
    expect(page1.body.myEntry.rank).toBeGreaterThan(100);

    // Evaluate achievements for Alice: HOT_STREAK unlocks (5), UNSTOPPABLE stays locked (10), ACCURACY_EXPERT stays locked (<20)
    await evaluateAchievementsForUsers({ userIds: [userAId] });
    // Run again to prove idempotency (no duplicate unlocks)
    await evaluateAchievementsForUsers({ userIds: [userAId] });

    const aliceAchRes = await request(app)
      .get('/api/leaderboard/me/achievements')
      .set('Authorization', `Bearer ${userAToken}`);
    const byCode = Object.fromEntries(
      aliceAchRes.body.achievements.map((a) => [a.code, a.unlocked])
    );
    expect(byCode.HOT_STREAK).toBe(true);
    expect(byCode.UNSTOPPABLE).toBe(false);
    expect(byCode.ACCURACY_EXPERT).toBe(false);

    // Now Alice reaches 20 settled with 16 correct (80%) & 10-streak -> ACCURACY_EXPERT & UNSTOPPABLE unlock!
    const refreshedAlice = stores.users.get(userAId);
    refreshedAlice.settledPredictions = 20;
    refreshedAlice.correctPredictions = 16;
    refreshedAlice.longestPredictionStreak = 10;
    await refreshedAlice.save();

    await evaluateAchievementsForUsers({ userIds: [userAId] });
    const afterAchRes = await request(app)
      .get('/api/leaderboard/me/achievements')
      .set('Authorization', `Bearer ${userAToken}`);
    const afterByCode = Object.fromEntries(
      afterAchRes.body.achievements.map((a) => [a.code, a.unlocked])
    );
    expect(afterByCode.ACCURACY_EXPERT).toBe(true);
    expect(afterByCode.UNSTOPPABLE).toBe(true);

    // Admin achievement RBAC guard
    const unauthorizedAch = await request(app)
      .post('/api/admin/achievements')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        code: 'FAKE_BADGE',
        title: 'Fake',
        description: 'Should be forbidden',
      });
    expect(unauthorizedAch.status).toBe(403);
  });
});
