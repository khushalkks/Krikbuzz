import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-phase4-jwt-secret';
process.env.JWT_SECRET = TEST_JWT_SECRET;

const stores = {
  users: new Map(),
  teams: new Map(),
  players: new Map(),
  matches: new Map(),
  innings: new Map(),
  balls: new Map(),
  audits: new Map(),
  outbox: new Map(),
};

let failNextAuditInsert = false;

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
    if (val && typeof val === 'object' && !(val instanceof RegExp) && !(val instanceof Date)) {
      if ('$ne' in val) {
        if (val.$ne === true && item[key] === true) return false;
        if (val.$ne !== true && String(item[key]) === String(val.$ne)) return false;
        continue;
      }
      if ('$gt' in val) {
        if (!(Number(item[key]) > Number(val.$gt))) return false;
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

function buildQuery(items, single = false) {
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
              ? makeDoc(
                  doc.sequenceNumber !== undefined
                    ? stores.balls
                    : doc.inningsNumber !== undefined
                      ? stores.innings
                      : stores.matches,
                  doc.toObject()
                )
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
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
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
        for (const existing of stores.balls.values()) {
          if (
            String(existing.match) === String(payload.match) &&
            existing.sequenceNumber === payload.sequenceNumber
          ) {
            const dup = new Error('Duplicate sequenceNumber');
            dup.code = 11000;
            throw dup;
          }
          if (
            payload.idempotencyKey &&
            String(existing.match) === String(payload.match) &&
            existing.idempotencyKey === payload.idempotencyKey
          ) {
            const dup = new Error('Duplicate idempotencyKey');
            dup.code = 11000;
            throw dup;
          }
        }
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
        throw new Error('Simulated audit persistence failure');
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
      return buildQuery(matched, false);
    },
    findOne(query = {}) {
      const matched = Array.from(stores.outbox.values()).filter((e) =>
        matchCriteria(e, query)
      );
      return buildQuery(matched, true);
    },
    async updateOne() {
      return { modifiedCount: 1 };
    },
  },
}));

const { default: app } = await import('../src/app.js');

function signTokenFor(userDoc) {
  return jwt.sign(
    { sub: String(userDoc._id), role: userDoc.role },
    TEST_JWT_SECRET,
    { expiresIn: '1h' }
  );
}

describe('Phase 4 Ball-by-Ball Scoring API & Atomicity', () => {
  let scorerToken;
  let adminToken;
  let userToken;
  let matchId;
  let innings1Id;
  let innings2Id;
  let indId;
  let ausId;
  let kohliId;
  let rohitId;
  let gillId;
  let cumminsId;
  let starcId;

  beforeAll(() => {
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);

    // Transactional session mock with full state snapshot + rollback on abort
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
    Object.values(stores).forEach((m) => m.clear());

    const admin = makeDoc(stores.users, {
      name: 'Admin',
      username: 'admin_kb',
      email: 'admin@krikbuzz.live',
      role: 'ADMIN',
    });
    const scorer = makeDoc(stores.users, {
      name: 'Official Scorer',
      username: 'scorer_kb',
      email: 'scorer@krikbuzz.live',
      role: 'SCORER',
    });
    const fan = makeDoc(stores.users, {
      name: 'Fan',
      username: 'fan_kb',
      email: 'fan@krikbuzz.live',
      role: 'USER',
    });
    await admin.save();
    await scorer.save();
    await fan.save();
    adminToken = signTokenFor(admin);
    scorerToken = signTokenFor(scorer);
    userToken = signTokenFor(fan);

    const ind = makeDoc(stores.teams, {
      name: 'India',
      shortName: 'IND',
      country: 'India',
    });
    const aus = makeDoc(stores.teams, {
      name: 'Australia',
      shortName: 'AUS',
      country: 'Australia',
    });
    await ind.save();
    await aus.save();
    indId = ind._id;
    ausId = aus._id;

    const kohli = makeDoc(stores.players, {
      fullName: 'Virat Kohli',
      shortName: 'V Kohli',
      team: indId,
      role: 'BATTER',
    });
    const rohit = makeDoc(stores.players, {
      fullName: 'Rohit Sharma',
      shortName: 'R Sharma',
      team: indId,
      role: 'BATTER',
    });
    const gill = makeDoc(stores.players, {
      fullName: 'Shubman Gill',
      shortName: 'S Gill',
      team: indId,
      role: 'BATTER',
    });
    const cummins = makeDoc(stores.players, {
      fullName: 'Pat Cummins',
      shortName: 'P Cummins',
      team: ausId,
      role: 'BOWLER',
    });
    const starc = makeDoc(stores.players, {
      fullName: 'Mitchell Starc',
      shortName: 'M Starc',
      team: ausId,
      role: 'BOWLER',
    });
    await Promise.all([
      kohli.save(),
      rohit.save(),
      gill.save(),
      cummins.save(),
      starc.save(),
    ]);
    kohliId = kohli._id;
    rohitId = rohit._id;
    gillId = gill._id;
    cumminsId = cummins._id;
    starcId = starc._id;

    const match = makeDoc(stores.matches, {
      title: 'IND vs AUS Live T20',
      shortTitle: 'IND vs AUS',
      format: 'T20',
      teamA: indId,
      teamB: ausId,
      venue: 'MCG',
      status: 'LIVE',
      currentInnings: 1,
      nextSequenceNumber: 0,
    });
    await match.save();
    matchId = match._id;

    const innings1 = makeDoc(stores.innings, {
      match: matchId,
      inningsNumber: 1,
      battingTeam: indId,
      bowlingTeam: ausId,
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      extras: 0,
      extrasBreakdown: { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalty: 0 },
      fallOfWickets: [],
      inningsStatus: 'IN_PROGRESS',
    });
    const innings2 = makeDoc(stores.innings, {
      match: matchId,
      inningsNumber: 2,
      battingTeam: ausId,
      bowlingTeam: indId,
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      extras: 0,
      extrasBreakdown: { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalty: 0 },
      fallOfWickets: [],
      inningsStatus: 'IN_PROGRESS',
    });
    await Promise.all([innings1.save(), innings2.save()]);
    innings1Id = innings1._id;
    innings2Id = innings2._id;
  });

  it('rejects unauthenticated and USER scoring requests, allows SCORER & ADMIN', async () => {
    const body = {
      striker: kohliId,
      nonStriker: rohitId,
      bowler: cumminsId,
      batterRuns: 1,
    };

    const unauth = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .send(body);
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${userToken}`)
      .send(body);
    expect(forbidden.status).toBe(403);

    // SCORER allowed on scoring route, still denied on team creation admin route
    const scorerDeniedTeam = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ name: 'England', shortName: 'ENG', country: 'England' });
    expect(scorerDeniedTeam.status).toBe(403);

    const scorerOk = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send(body);
    expect(scorerOk.status).toBe(201);
    expect(scorerOk.body.ball.sequenceNumber).toBe(1);
    expect(scorerOk.body.scorecard.totalRuns).toBe(1);
  });

  it('rejects invalid player team assignments with 400 and missing players with 404', async () => {
    const wrongBowler = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: kohliId,
        nonStriker: rohitId,
        bowler: gillId, // belongs to battingTeam IND, not bowlingTeam AUS
        batterRuns: 0,
      });
    expect(wrongBowler.status).toBe(400);

    const missingPlayer = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: newObjectId(),
        nonStriker: rohitId,
        bowler: cumminsId,
        batterRuns: 0,
      });
    expect(missingPlayer.status).toBe(404);
  });

  it('deduplicates idempotent retries without double-scoring', async () => {
    const key = 'req-over-1-ball-1';
    const payload = {
      striker: kohliId,
      nonStriker: rohitId,
      bowler: cumminsId,
      batterRuns: 4,
    };

    const first = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', key)
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.deduplicated).toBe(false);

    const retry = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', key)
      .send(payload);
    expect(retry.status).toBe(200);
    expect(retry.body.deduplicated).toBe(true);
    expect(retry.body.ball.sequenceNumber).toBe(first.body.ball.sequenceNumber);
    expect(stores.balls.size).toBe(1);
    expect(stores.innings.get(innings1Id).totalRuns).toBe(4);
  });

  it('handles concurrent scoring requests cleanly with strictly unique sequence numbers', async () => {
    const requests = [1, 2, 4, 6, 0].map((runs) =>
      request(app)
        .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          striker: kohliId,
          nonStriker: rohitId,
          bowler: cumminsId,
          batterRuns: runs,
        })
    );

    const responses = await Promise.all(requests);
    expect(responses.every((r) => r.status === 201)).toBe(true);

    const sequences = responses.map((r) => r.body.ball.sequenceNumber);
    expect(new Set(sequences).size).toBe(5);
    expect(sequences.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    expect(stores.innings.get(innings1Id).totalRuns).toBe(13);
    expect(stores.innings.get(innings1Id).legalBalls).toBe(5);
  });

  it('rolls back entire scoring transaction if audit logging fails', async () => {
    // Score 1 valid delivery first
    await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: kohliId,
        nonStriker: rohitId,
        bowler: cumminsId,
        batterRuns: 6,
      });

    expect(stores.balls.size).toBe(1);
    expect(stores.matches.get(matchId).nextSequenceNumber).toBe(1);

    // Inject failure during audit creation
    failNextAuditInsert = true;
    const failedRes = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: kohliId,
        nonStriker: rohitId,
        bowler: cumminsId,
        batterRuns: 4,
      });
    expect(failedRes.status).toBe(500);

    // Verify complete rollback
    expect(stores.balls.size).toBe(1);
    expect(stores.innings.get(innings1Id).totalRuns).toBe(6);
    expect(stores.innings.get(innings1Id).legalBalls).toBe(1);
    expect(stores.matches.get(matchId).nextSequenceNumber).toBe(1);
  });

  it('records full ball flow and reverses state non-destructively on undo without reusing sequence numbers', async () => {
    const deliveries = [
      { striker: kohliId, nonStriker: rohitId, bowler: cumminsId, batterRuns: 4 },
      {
        striker: kohliId,
        nonStriker: rohitId,
        bowler: cumminsId,
        extraType: 'WIDE',
        batterRuns: 0,
        extras: 1,
      },
      {
        striker: kohliId,
        nonStriker: rohitId,
        bowler: cumminsId,
        extraType: 'NO_BALL',
        batterRuns: 1,
        isWicket: true,
        wicketType: 'RUN_OUT',
        dismissedPlayer: rohitId,
        fielder: starcId,
      },
    ];

    for (const d of deliveries) {
      const res = await request(app)
        .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(d);
      expect(res.status).toBe(201);
    }

    // Score before undo: 4 + 1(wd) + 2(nb+1) = 7, 1 wicket, 1 legal ball
    const preUndoCard = await request(app).get(
      `/api/matches/${matchId}/innings/${innings1Id}/scorecard`
    );
    expect(preUndoCard.status).toBe(200);
    expect(preUndoCard.body.scorecard.totalRuns).toBe(7);
    expect(preUndoCard.body.scorecard.wickets).toBe(1);
    expect(preUndoCard.body.scorecard.legalBalls).toBe(1);
    expect(preUndoCard.body.scorecard.fallOfWickets).toHaveLength(1);

    // Undo the run-out no-ball
    const undoRes = await request(app)
      .post(
        `/api/admin/matches/${matchId}/innings/${innings1Id}/undo-last-ball`
      )
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ reason: 'TV umpire reversed run-out call' });
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.undoneBall.isUndone).toBe(true);
    expect(undoRes.body.audit.actionType).toBe('BALL_UNDONE');
    expect(undoRes.body.scorecard.totalRuns).toBe(5);
    expect(undoRes.body.scorecard.wickets).toBe(0);
    expect(undoRes.body.scorecard.fallOfWickets).toHaveLength(0);
    // Undone ball still exists in Ball collection (never deleted)
    expect(stores.balls.size).toBe(3);

    // Next delivery must get sequenceNumber 5 (1,2,3 were balls, 4 was undo audit) -> never reuses 3!
    const nextBall = await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings1Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: kohliId,
        nonStriker: rohitId,
        bowler: cumminsId,
        batterRuns: 6,
      });
    expect(nextBall.status).toBe(201);
    expect(nextBall.body.ball.sequenceNumber).toBe(5);

    // Public endpoints: /summary and /balls pagination
    const summaryRes = await request(app).get(
      `/api/matches/${matchId}/innings/${innings1Id}/summary`
    );
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.summary.totalRuns).toBe(11);
    expect(summaryRes.body.summary.overs).toBe('0.2');

    const ballsRes = await request(app).get(
      `/api/matches/${matchId}/innings/${innings1Id}/balls?page=1&limit=2&order=desc`
    );
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls).toHaveLength(2);
    expect(ballsRes.body.pagination.total).toBe(3);
    expect(ballsRes.body.pagination.totalPages).toBe(2);

    // Prevent undo in innings1 once innings2 has a later active ball
    await request(app)
      .post(`/api/admin/matches/${matchId}/innings/${innings2Id}/balls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        striker: cumminsId,
        nonStriker: starcId,
        bowler: kohliId,
        batterRuns: 1,
      });
    const blockedUndo = await request(app)
      .post(
        `/api/admin/matches/${matchId}/innings/${innings1Id}/undo-last-ball`
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Cannot undo earlier innings' });
    expect(blockedUndo.status).toBe(409);
  });
});
