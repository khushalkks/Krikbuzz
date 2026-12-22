import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-isolated-jwt-secret-key';
process.env.JWT_SECRET = TEST_JWT_SECRET;

// Isolated in-memory store backed by real bcrypt hashing
const usersStore = new Map();
let idCounter = 1;

function buildMockUserDoc(data) {
  const doc = {
    _id: String(idCounter++),
    name: data.name,
    username: data.username,
    email: data.email.toLowerCase(),
    password: data.password,
    role: data.role || 'USER',
    avatar: data.avatar || '',
    favoriteTeam: data.favoriteTeam || 'India (IND)',
    points: data.points ?? 0,
    predictionStreak: data.predictionStreak ?? 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    async comparePassword(candidate) {
      return bcrypt.compare(candidate, this.password);
    },
    toObject() {
      return {
        _id: this._id,
        name: this.name,
        username: this.username,
        email: this.email,
        role: this.role,
        avatar: this.avatar,
        favoriteTeam: this.favoriteTeam,
        points: this.points,
        predictionStreak: this.predictionStreak,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
      };
    },
  };
  return doc;
}

vi.mock('../src/models/User.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    User: {
      findOne: vi.fn((query) => {
        const match = Array.from(usersStore.values()).find((u) => {
          if (query.email) return u.email === query.email.toLowerCase();
          if (query.username) return u.username === query.username.toLowerCase();
          if (query.role) return u.role === query.role;
          return false;
        });

        const resultObj = match ? { ...match, toObject: match.toObject } : null;
        return {
          select: vi.fn(async () => match || null),
          then: (resolve, reject) =>
            Promise.resolve(
              resultObj
                ? {
                    ...resultObj,
                    password:
                      undefined /* stripped unless .select('+password') */,
                  }
                : null
            ).then(resolve, reject),
        };
      }),
      findById: vi.fn(async (id) => {
        const found = usersStore.get(String(id));
        if (!found) return null;
        return {
          ...found,
          password: undefined,
          toObject: found.toObject,
        };
      }),
      create: vi.fn(async (payload) => {
        const hashedPassword = await bcrypt.hash(payload.password, 10);
        const doc = buildMockUserDoc({
          ...payload,
          password: hashedPassword,
        });
        usersStore.set(doc._id, doc);
        return doc;
      }),
    },
  };
});

const { createApp } = await import('../src/app.js');

describe('Phase 2: Authentication & Authorization APIs', () => {
  const app = createApp({ enableRateLimiter: false });

  beforeEach(() => {
    usersStore.clear();
    idCounter = 1;
  });

  it('1 & 12. registers a USER successfully, hashes password, ignores client role, and never returns password hash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Aarav Mehta',
      email: 'Aarav@Example.com',
      password: 'Password123',
      role: 'ADMIN', // attempt privilege escalation
      points: 99999,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe('aarav@example.com');
    expect(res.body.user.role).toBe('USER');
    expect(res.body.user.points).toBe(0);
    expect(res.body.user.password).toBeUndefined();

    const stored = Array.from(usersStore.values())[0];
    expect(stored.password).not.toBe('Password123');
    expect(stored.password.startsWith('$2')).toBe(true);
  });

  it('2. rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'First User',
      email: 'dup@example.com',
      password: 'Password123',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Second User',
      email: 'DUP@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('3. rejects invalid email and short password on registration with 400', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('4 & 12. logs in with valid credentials and never returns password hash', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Kabir',
      email: 'kabir@example.com',
      password: 'Password123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'kabir@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe('kabir@example.com');
    expect(res.body.user.password).toBeUndefined();
  });

  it('5. rejects incorrect password with generic 401 message', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Kabir',
      email: 'kabir@example.com',
      password: 'Password123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'kabir@example.com',
      password: 'WrongPassword',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('6. rejects missing authorization token on GET /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('7. rejects malformed/invalid JWT token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid authentication token');
  });

  it('8. rejects expired JWT token', async () => {
    const expiredToken = jwt.sign(
      { sub: '1', role: 'USER' },
      TEST_JWT_SECRET,
      { expiresIn: -10 }
    );

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication token has expired');
  });

  it('9 & 12. accesses protected GET /api/auth/me with valid token and excludes password', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Ananya Verma',
      email: 'ananya@example.com',
      password: 'Password123',
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.email).toBe('ananya@example.com');
    expect(res.body.user.password).toBeUndefined();
  });

  it('10. denies USER role accessing ADMIN-only endpoint with 403', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Regular Fan',
      email: 'fan@example.com',
      password: 'Password123',
    });

    const res = await request(app)
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${reg.body.token}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('11. allows ADMIN role to access ADMIN-only endpoint', async () => {
    const adminDoc = buildMockUserDoc({
      name: 'Studio Admin',
      username: 'studio_admin',
      email: 'admin@krikbuzz.live',
      password: await bcrypt.hash('AdminSecret123', 10),
      role: 'ADMIN',
    });
    usersStore.set(adminDoc._id, adminDoc);

    const adminToken = jwt.sign(
      { sub: adminDoc._id, role: adminDoc.role },
      TEST_JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app)
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.admin.role).toBe('ADMIN');
  });

  it('POST /api/auth/logout returns honest stateless logout contract', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/discard/i);
  });
});
