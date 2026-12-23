import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-phase3-jwt-secret';
process.env.JWT_SECRET = TEST_JWT_SECRET;

const stores = {
  users: new Map(),
  teams: new Map(),
  players: new Map(),
  matches: new Map(),
  innings: new Map(),
};

function newObjectId() {
  return new mongoose.Types.ObjectId().toString();
}

function makeDoc(storeMap, data) {
  const id = data._id ? String(data._id) : newObjectId();
  const doc = {
    ...data,
    _id: id,
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    toObject() {
      const copy = { ...this };
      delete copy.toObject;
      delete copy.save;
      return copy;
    },
    async save() {
      this.updatedAt = new Date().toISOString();
      storeMap.set(String(this._id), this);
      return this;
    },
  };
  return doc;
}

function matchCriteria(item, query = {}) {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or') {
      if (!val.some((sub) => matchCriteria(item, sub))) return false;
      continue;
    }
    if (key === '_id' && val && typeof val === 'object' && val.$ne) {
      if (String(item._id) === String(val.$ne)) return false;
      continue;
    }
    if (key === '_id' && val && typeof val === 'object' && val.$in) {
      if (!val.$in.map(String).includes(String(item._id))) return false;
      continue;
    }
    if (val && typeof val === 'object' && !(val instanceof RegExp) && !(val instanceof Date)) {
      if (val.$in) {
        if (!val.$in.map(String).includes(String(item[key]))) return false;
        continue;
      }
      if (val.$gte || val.$lte) {
        const t = new Date(item[key]).getTime();
        if (val.$gte && t < new Date(val.$gte).getTime()) return false;
        if (val.$lte && t > new Date(val.$lte).getTime()) return false;
        continue;
      }
    }
    if (val instanceof RegExp) {
      if (!val.test(String(item[key] || ''))) return false;
      continue;
    }
    if (String(item[key]) !== String(val)) return false;
  }
  return true;
}

function buildQuery(items, single = false) {
  let result = items;
  const populateSpecs = [];

  const api = {
    populate(field) {
      populateSpecs.push(field);
      return api;
    },
    sort(sortArg) {
      if (Array.isArray(result)) {
        const key =
          typeof sortArg === 'string'
            ? sortArg.replace(/^-/, '')
            : Object.keys(sortArg)[0];
        const desc =
          typeof sortArg === 'string'
            ? sortArg.startsWith('-')
            : sortArg[key] === -1;
        result = [...result].sort((a, b) => {
          const av = a[key];
          const bv = b[key];
          if (av < bv) return desc ? 1 : -1;
          if (av > bv) return desc ? -1 : 1;
          return 0;
        });
      }
      return api;
    },
    skip(n) {
      if (Array.isArray(result)) result = result.slice(n);
      return api;
    },
    limit(n) {
      if (Array.isArray(result)) result = result.slice(0, n);
      return api;
    },
    then(resolve, reject) {
      const resolvePopulated = (doc) => {
        if (!doc) return null;
        const copy = { ...doc, toObject: () => ({ ...copy }) };
        for (const field of populateSpecs) {
          if (!copy[field]) continue;
          const refId = String(copy[field]);
          const target =
            stores.teams.get(refId) ||
            stores.matches.get(refId) ||
            null;
          if (target) {
            copy[field] = target.toObject();
          }
        }
        return copy;
      };
      const out = single
        ? resolvePopulated(result)
        : result.map(resolvePopulated);
      return Promise.resolve(out).then(resolve, reject);
    },
  };
  return api;
}

vi.mock('../src/models/User.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    User: {
      findById: vi.fn(async (id) => stores.users.get(String(id)) || null),
      findOne: vi.fn(async (query) =>
        Array.from(stores.users.values()).find((u) =>
          matchCriteria(u, query)
        ) || null
      ),
    },
  };
});

vi.mock('../src/models/Team.js', () => ({
  Team: {
    find: vi.fn((query = {}) =>
      buildQuery(
        Array.from(stores.teams.values()).filter((t) => matchCriteria(t, query))
      )
    ),
    findById: vi.fn((id) =>
      buildQuery(stores.teams.get(String(id)) || null, true)
    ),
    findOne: vi.fn((query = {}) =>
      buildQuery(
        Array.from(stores.teams.values()).find((t) =>
          matchCriteria(t, query)
        ) || null,
        true
      )
    ),
    create: vi.fn(async (payload) => {
      const doc = makeDoc(stores.teams, payload);
      stores.teams.set(doc._id, doc);
      return doc;
    }),
    deleteOne: vi.fn(async ({ _id }) => {
      stores.teams.delete(String(_id));
    }),
  },
}));

vi.mock('../src/models/Player.js', () => ({
  Player: {
    find: vi.fn((query = {}) =>
      buildQuery(
        Array.from(stores.players.values()).filter((p) =>
          matchCriteria(p, query)
        )
      )
    ),
    findById: vi.fn((id) =>
      buildQuery(stores.players.get(String(id)) || null, true)
    ),
    findOne: vi.fn((query = {}) =>
      buildQuery(
        Array.from(stores.players.values()).find((p) =>
          matchCriteria(p, query)
        ) || null,
        true
      )
    ),
    exists: vi.fn(async (query = {}) =>
      Array.from(stores.players.values()).some((p) => matchCriteria(p, query))
    ),
    create: vi.fn(async (payload) => {
      const doc = makeDoc(stores.players, payload);
      stores.players.set(doc._id, doc);
      return doc;
    }),
    deleteOne: vi.fn(async ({ _id }) => {
      stores.players.delete(String(_id));
    }),
  },
}));

vi.mock('../src/models/Match.js', () => ({
  Match: {
    find: vi.fn((query = {}) =>
      buildQuery(
        Array.from(stores.matches.values()).filter((m) =>
          matchCriteria(m, query)
        )
      )
    ),
    countDocuments: vi.fn(async (query = {}) =>
      Array.from(stores.matches.values()).filter((m) => matchCriteria(m, query))
        .length
    ),
    findById: vi.fn((id) =>
      buildQuery(stores.matches.get(String(id)) || null, true)
    ),
    exists: vi.fn(async (query = {}) =>
      Array.from(stores.matches.values()).some((m) => matchCriteria(m, query))
    ),
    create: vi.fn(async (payload) => {
      const doc = makeDoc(stores.matches, payload);
      stores.matches.set(doc._id, doc);
      return doc;
    }),
    updateOne: vi.fn(async ({ _id }, { $set }) => {
      const doc = stores.matches.get(String(_id));
      if (doc && $set) Object.assign(doc, $set);
    }),
    deleteOne: vi.fn(async ({ _id }) => {
      stores.matches.delete(String(_id));
    }),
  },
}));

vi.mock('../src/models/Innings.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    Innings: {
      find: vi.fn((query = {}) =>
        buildQuery(
          Array.from(stores.innings.values()).filter((i) =>
            matchCriteria(i, query)
          )
        )
      ),
      findById: vi.fn((id) =>
        buildQuery(stores.innings.get(String(id)) || null, true)
      ),
      findOne: vi.fn((query = {}) =>
        buildQuery(
          Array.from(stores.innings.values()).find((i) =>
            matchCriteria(i, query)
          ) || null,
          true
        )
      ),
      exists: vi.fn(async (query = {}) =>
        Array.from(stores.innings.values()).some((i) => matchCriteria(i, query))
      ),
      create: vi.fn(async (payload) => {
        const list = Array.isArray(payload) ? payload : [payload];
        const created = list.map((item) => {
          const doc = makeDoc(stores.innings, item);
          stores.innings.set(doc._id, doc);
          return doc;
        });
        return Array.isArray(payload) ? created : created[0];
      }),
      deleteMany: vi.fn(async ({ match }) => {
        for (const [key, val] of stores.innings.entries()) {
          if (String(val.match) === String(match)) {
            stores.innings.delete(key);
          }
        }
      }),
    },
  };
});

const { createApp } = await import('../src/app.js');

describe('Phase 3: Cricket Match Management & User Profile APIs', () => {
  const app = createApp({ enableRateLimiter: false });
  let adminToken;
  let userToken;
  let regularUser;

  beforeEach(() => {
    stores.users.clear();
    stores.teams.clear();
    stores.players.clear();
    stores.matches.clear();
    stores.innings.clear();

    const admin = makeDoc(stores.users, {
      name: 'Studio Admin',
      username: 'studio_admin',
      email: 'admin@krikbuzz.live',
      role: 'ADMIN',
      favoriteTeam: 'India (IND)',
      points: 0,
      predictionStreak: 0,
    });
    stores.users.set(admin._id, admin);
    adminToken = jwt.sign({ sub: admin._id, role: 'ADMIN' }, TEST_JWT_SECRET, {
      expiresIn: '1h',
    });

    regularUser = makeDoc(stores.users, {
      name: 'Aarav Mehta',
      username: 'aarav_xi',
      email: 'aarav@krikbuzz.live',
      role: 'USER',
      favoriteTeam: 'India (IND)',
      points: 120,
      predictionStreak: 3,
    });
    stores.users.set(regularUser._id, regularUser);
    userToken = jwt.sign(
      { sub: regularUser._id, role: 'USER' },
      TEST_JWT_SECRET,
      { expiresIn: '1h' }
    );
  });

  async function seedTwoTeams() {
    const t1 = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'India', shortName: 'IND', country: 'India' });

    const t2 = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Australia', shortName: 'AUS', country: 'Australia' });

    return { ind: t1.body.team, aus: t2.body.team };
  }

  it('1 & 2. creates a team and rejects duplicate team name/shortName with 409', async () => {
    const res1 = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'India',
        shortName: 'IND',
        country: 'India',
        primaryColor: '#0284C7',
      });
    expect(res1.status).toBe(201);
    expect(res1.body.team.shortName).toBe('IND');

    const resDup = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'India', shortName: 'IND2', country: 'India' });
    expect(resDup.status).toBe(409);
  });

  it('3 & 4. creates a player and rejects invalid/missing team reference with 404', async () => {
    const { ind } = await seedTwoTeams();

    const ok = await request(app)
      .post('/api/admin/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Suryakumar Yadav',
        shortName: 'S. Yadav',
        team: ind._id,
        role: 'BATTER',
        nationality: 'India',
      });
    expect(ok.status).toBe(201);
    expect(ok.body.player.fullName).toBe('Suryakumar Yadav');

    const missingTeam = await request(app)
      .post('/api/admin/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Virat Kohli',
        shortName: 'V. Kohli',
        team: newObjectId(),
        role: 'BATTER',
        nationality: 'India',
      });
    expect(missingTeam.status).toBe(404);
  });

  it('5 & 6. creates a match and prevents a team from playing against itself', async () => {
    const { ind, aus } = await seedTwoTeams();

    const ok = await request(app)
      .post('/api/admin/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'India vs Australia 1st T20I',
        shortTitle: 'IND vs AUS 1st T20I',
        format: 'T20',
        teamA: ind._id,
        teamB: aus._id,
        venue: 'MCG',
        startTime: new Date().toISOString(),
        status: 'LIVE',
      });
    expect(ok.status).toBe(201);
    expect(ok.body.match.status).toBe('LIVE');

    const selfMatch = await request(app)
      .post('/api/admin/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Invalid Self Match',
        shortTitle: 'IND vs IND',
        format: 'T20',
        teamA: ind._id,
        teamB: ind._id,
        venue: 'MCG',
        startTime: new Date().toISOString(),
      });
    expect(selfMatch.status).toBe(400);
  });

  it('7, 8, 9 & 10. supports match filters, /live, /upcoming, and match detail/scorecard endpoints', async () => {
    const { ind, aus } = await seedTwoTeams();

    const liveRes = await request(app)
      .post('/api/admin/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Live T20 Match',
        shortTitle: 'IND vs AUS T20',
        format: 'T20',
        teamA: ind._id,
        teamB: aus._id,
        venue: 'MCG',
        startTime: '2026-12-23T10:00:00.000Z',
        status: 'LIVE',
      });

    await request(app)
      .post('/api/admin/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Upcoming ODI Match',
        shortTitle: 'IND vs AUS ODI',
        format: 'ODI',
        teamA: ind._id,
        teamB: aus._id,
        venue: 'SCG',
        startTime: '2026-12-25T10:00:00.000Z',
        status: 'UPCOMING',
      });

    const filtered = await request(app).get(
      `/api/matches?status=UPCOMING&format=ODI&team=${ind._id}&date=2026-12-25&page=1&limit=5`
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.matches).toHaveLength(1);
    expect(filtered.body.pagination.total).toBe(1);

    const liveList = await request(app).get('/api/matches/live');
    expect(liveList.status).toBe(200);
    expect(liveList.body.matches).toHaveLength(1);
    expect(liveList.body.matches[0].status).toBe('LIVE');

    const upcomingList = await request(app).get('/api/matches/upcoming');
    expect(upcomingList.status).toBe(200);
    expect(upcomingList.body.matches).toHaveLength(1);
    expect(upcomingList.body.matches[0].status).toBe('UPCOMING');

    const detail = await request(app).get(
      `/api/matches/${liveRes.body.match._id}`
    );
    expect(detail.status).toBe(200);
    expect(detail.body.match.title).toBe('Live T20 Match');

    const scorecard = await request(app).get(
      `/api/matches/${liveRes.body.match._id}/scorecard`
    );
    expect(scorecard.status).toBe(200);
    expect(Array.isArray(scorecard.body.innings)).toBe(true);
  });

  it('11, 12 & 13. creates innings, prevents duplicate inningsNumber, and validates team membership', async () => {
    const { ind, aus } = await seedTwoTeams();
    const engRes = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'England', shortName: 'ENG', country: 'England' });
    const eng = engRes.body.team;

    const matchRes = await request(app)
      .post('/api/admin/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'IND vs AUS',
        shortTitle: 'IND v AUS',
        format: 'T20',
        teamA: ind._id,
        teamB: aus._id,
        venue: 'MCG',
        startTime: new Date().toISOString(),
        status: 'LIVE',
      });
    const matchId = matchRes.body.match._id;

    const inn1 = await request(app)
      .post(`/api/admin/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inningsNumber: 1,
        battingTeam: ind._id,
        bowlingTeam: aus._id,
        totalRuns: 176,
        wickets: 4,
        legalBalls: 104,
        inningsStatus: 'IN_PROGRESS',
      });
    expect(inn1.status).toBe(201);
    expect(inn1.body.innings.overs).toBe('17.2');

    const dupInn = await request(app)
      .post(`/api/admin/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inningsNumber: 1,
        battingTeam: aus._id,
        bowlingTeam: ind._id,
      });
    expect(dupInn.status).toBe(409);

    const invalidTeamInn = await request(app)
      .post(`/api/admin/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inningsNumber: 2,
        battingTeam: eng._id,
        bowlingTeam: ind._id,
      });
    expect(invalidTeamInn.status).toBe(400);
  });

  it('14, 15 & 16. enforces ADMIN role on admin APIs and returns 404 for missing resources', async () => {
    const denied = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'New Zealand', shortName: 'NZ', country: 'New Zealand' });
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .post('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'New Zealand', shortName: 'NZ', country: 'New Zealand' });
    expect(allowed.status).toBe(201);

    const missingId = newObjectId();
    expect((await request(app).get(`/api/teams/${missingId}`)).status).toBe(404);
    expect((await request(app).get(`/api/players/${missingId}`)).status).toBe(404);
    expect((await request(app).get(`/api/matches/${missingId}`)).status).toBe(404);
  });

  it('17. allows authenticated users to update permitted profile fields and blocks role/points escalation', async () => {
    const allowed = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Aarav Updated', favoriteTeam: 'Australia (AUS)' });

    expect(allowed.status).toBe(200);
    expect(allowed.body.user.name).toBe('Aarav Updated');
    expect(allowed.body.user.favoriteTeam).toBe('Australia (AUS)');
    expect(allowed.body.user.role).toBe('USER');
    expect(allowed.body.user.points).toBe(120);

    const forbidden = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ role: 'ADMIN', points: 99999 });

    expect(forbidden.status).toBe(400);
    expect(regularUser.role).toBe('USER');
    expect(regularUser.points).toBe(120);
  });
});
