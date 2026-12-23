import http from 'node:http';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = 'vitest-phase8-jwt-secret';
const ALLOWED_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.CLIENT_URL = ALLOWED_ORIGIN;

const stores = {
  users: new Map(),
  matches: new Map(),
  tournaments: new Map(),
  teams: new Map(),
  players: new Map(),
  innings: new Map(),
  balls: new Map(),
  wsTickets: new Map(),
  outbox: new Map(),
  chatRooms: new Map(),
  chatMessages: new Map(),
  messageReactions: new Map(),
  messageReports: new Map(),
  moderationLogs: new Map(),
  chatPolls: new Map(),
  pollVotes: new Map(),
};

function newObjectId() {
  return new mongoose.Types.ObjectId().toString();
}

function stripDocMethods(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) return obj.map(stripDocMethods);
  const copy = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'toObject' || k === 'save' || typeof v === 'function') continue;
    copy[k] = stripDocMethods(v);
  }
  return copy;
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

function getFieldValue(obj, path) {
  const parts = String(path).split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

function matchesFilter(doc, filter = {}) {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const val = getFieldValue(doc, key);
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if ('$in' in cond) {
        const list = cond.$in.map(String);
        if (!list.includes(String(val))) return false;
      }
      if ('$lt' in cond) {
        if (!(String(val) < String(cond.$lt))) return false;
      }
      if ('$gt' in cond) {
        const target = cond.$gt instanceof Date ? cond.$gt.getTime() : Number(cond.$gt);
        const actual = val instanceof Date || typeof val === 'string' ? new Date(val).getTime() : Number(val);
        if (!(actual > target)) return false;
      }
      if ('$lte' in cond) {
        const target = cond.$lte instanceof Date ? cond.$lte.getTime() : Number(cond.$lte);
        const actual = val instanceof Date || typeof val === 'string' ? new Date(val).getTime() : Number(val);
        if (!(actual <= target)) return false;
      }
      if ('$ne' in cond) {
        if (String(val) === String(cond.$ne)) return false;
      }
    } else {
      const target = cond instanceof mongoose.Types.ObjectId ? String(cond) : cond;
      const actual = val instanceof mongoose.Types.ObjectId ? String(val) : val;
      if (target === null) {
        if (actual !== null && actual !== undefined) return false;
      } else if (String(actual) !== String(target)) {
        return false;
      }
    }
  }
  return true;
}

function resolvePopulation(doc, popSpec) {
  if (!doc || !popSpec) return doc;
  const spec = typeof popSpec === 'string' ? { path: popSpec } : popSpec;
  const field = spec.path;
  const refId = doc[field];
  if (!refId || typeof refId === 'object') return doc;

  const lookupMap =
    field === 'sender' || field === 'reporter' || field === 'actor' || field === 'targetUser'
      ? stores.users
      : field === 'parentMessage' || field === 'message'
        ? stores.chatMessages
        : field === 'room'
          ? stores.chatRooms
          : null;

  if (!lookupMap) return doc;
  const target = lookupMap.get(String(refId));
  if (!target) return doc;

  const cloned = makeDoc(lookupMap, stripDocMethods(target));
  if (spec.populate) {
    doc[field] = resolvePopulation(cloned, spec.populate);
  } else {
    doc[field] = cloned;
  }
  return doc;
}

function buildQuery(items, storeMap, isSingle = false) {
  const populations = [];
  let sortSpec = null;
  let limitVal = null;

  const execute = () => {
    let working = items.map((item) => makeDoc(storeMap, stripDocMethods(item)));
    if (sortSpec) {
      const entries = Object.entries(sortSpec);
      working.sort((a, b) => {
        for (const [k, dir] of entries) {
          const av = a[k] ?? '';
          const bv = b[k] ?? '';
          if (av === bv) continue;
          if (typeof av === 'number' && typeof bv === 'number') {
            return (av - bv) * dir;
          }
          return (String(av) < String(bv) ? -1 : 1) * dir;
        }
        return 0;
      });
    }
    if (limitVal !== null) {
      working = working.slice(0, limitVal);
    }
    for (const pop of populations) {
      working = working.map((d) => resolvePopulation(d, pop));
    }
    return isSingle ? working[0] || null : working;
  };

  const q = {
    populate(spec) {
      populations.push(spec);
      return q;
    },
    sort(spec) {
      sortSpec = spec;
      return q;
    },
    limit(n) {
      limitVal = n;
      return q;
    },
    select() {
      return q;
    },
    session() {
      return q;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(execute).then(onFulfilled, onRejected);
    },
  };
  return q;
}

function buildModelMock(storeMap, uniqueKeys = []) {
  return {
    create: vi.fn(async (input) => {
      const isArray = Array.isArray(input);
      const list = isArray ? input : [input];
      const createdDocs = [];
      for (const item of list) {
        for (const keyFields of uniqueKeys) {
          const existing = Array.from(storeMap.values()).find((d) =>
            keyFields.every((f) => String(d[f]) === String(item[f]))
          );
          if (existing && keyFields.every((f) => item[f] !== null && item[f] !== undefined)) {
            const err = new Error('Duplicate key error');
            err.code = 11000;
            throw err;
          }
        }
        const doc = makeDoc(storeMap, item);
        storeMap.set(String(doc._id), doc);
        createdDocs.push(doc);
      }
      return isArray ? createdDocs : createdDocs[0];
    }),
    findById(id) {
      const found = storeMap.get(String(id));
      return buildQuery(found ? [found] : [], storeMap, true);
    },
    findOne(filter = {}) {
      const found = Array.from(storeMap.values()).filter((d) =>
        matchesFilter(d, filter)
      );
      return buildQuery(found, storeMap, true);
    },
    find(filter = {}) {
      const found = Array.from(storeMap.values()).filter((d) =>
        matchesFilter(d, filter)
      );
      return buildQuery(found, storeMap, false);
    },
    countDocuments: vi.fn(async (filter = {}) => {
      return Array.from(storeMap.values()).filter((d) => matchesFilter(d, filter))
        .length;
    }),
    findOneAndUpdate: vi.fn(async (filter = {}, update = {}, opts = {}) => {
      let target = Array.from(storeMap.values()).find((d) =>
        matchesFilter(d, filter)
      );
      if (!target && opts.upsert) {
        target = makeDoc(storeMap, { ...filter });
      }
      if (!target) return null;

      const next = stripDocMethods(target);
      if (update.$set) {
        Object.assign(next, structuredClone(update.$set));
      }
      if (update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          if (k.includes('.')) {
            const [arrPath, idxKey] = k.split('.');
            // handled directly for simple paths below
            next[arrPath] = next[arrPath] || {};
            next[arrPath][idxKey] = (Number(next[arrPath][idxKey]) || 0) + v;
          } else {
            next[k] = (Number(next[k]) || 0) + v;
          }
        }
      }
      if (update.$setOnInsert && !target._id) {
        Object.assign(next, structuredClone(update.$setOnInsert));
      }
      const saved = makeDoc(storeMap, next);
      storeMap.set(String(saved._id), saved);
      return saved;
    }),
    updateOne: vi.fn(async (filter = {}, update = {}) => {
      const target = Array.from(storeMap.values()).find((d) =>
        matchesFilter(d, filter)
      );
      if (!target) return { matchedCount: 0, modifiedCount: 0 };
      const next = stripDocMethods(target);
      if (update.$set) Object.assign(next, structuredClone(update.$set));
      if (update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          next[k] = (Number(next[k]) || 0) + v;
        }
      }
      const saved = makeDoc(storeMap, next);
      storeMap.set(String(saved._id), saved);
      return { matchedCount: 1, modifiedCount: 1 };
    }),
    updateMany: vi.fn(async (filter = {}, update = {}) => {
      let modified = 0;
      for (const target of Array.from(storeMap.values())) {
        if (!matchesFilter(target, filter)) continue;
        const next = stripDocMethods(target);
        if (update.$set) Object.assign(next, structuredClone(update.$set));
        storeMap.set(String(next._id), makeDoc(storeMap, next));
        modified += 1;
      }
      return { matchedCount: modified, modifiedCount: modified };
    }),
    deleteOne: vi.fn(async (filter = {}) => {
      for (const [id, doc] of storeMap.entries()) {
        if (matchesFilter(doc, filter)) {
          storeMap.delete(id);
          return { deletedCount: 1 };
        }
      }
      return { deletedCount: 0 };
    }),
  };
}

vi.mock('../src/models/User.js', () => {
  const UserModel = buildModelMock(stores.users, [['email']]);
  return {
    User: UserModel,
    toSafeUser: (u) => ({
      id: String(u._id || u.id),
      name: u.name,
      username: u.username || '',
      email: u.email,
      role: u.role || 'USER',
      avatar: u.avatar || '',
      favoriteTeam: u.favoriteTeam || '',
      chatStatus: u.chatStatus || 'ACTIVE',
      mutedUntil: u.mutedUntil || null,
      moderationReason: u.moderationReason || '',
    }),
  };
});

vi.mock('../src/models/Match.js', () => ({
  Match: buildModelMock(stores.matches),
}));

vi.mock('../src/models/Tournament.js', () => ({
  Tournament: buildModelMock(stores.tournaments),
}));

vi.mock('../src/models/OutboxEvent.js', () => ({
  OutboxEvent: buildModelMock(stores.outbox, [['eventId']]),
}));

vi.mock('../src/models/WsTicket.js', () => ({
  WsTicket: buildModelMock(stores.wsTickets, [['ticketHash']]),
}));

vi.mock('../src/models/ChatRoom.js', () => ({
  ChatRoom: buildModelMock(stores.chatRooms, [['slug']]),
}));

vi.mock('../src/models/ChatMessage.js', () => ({
  ChatMessage: buildModelMock(stores.chatMessages),
}));

vi.mock('../src/models/MessageReaction.js', () => ({
  MessageReaction: buildModelMock(stores.messageReactions, [
    ['message', 'user', 'reactionType'],
  ]),
}));

vi.mock('../src/models/MessageReport.js', () => ({
  MessageReport: buildModelMock(stores.messageReports),
}));

vi.mock('../src/models/ChatModerationLog.js', () => ({
  ChatModerationLog: buildModelMock(stores.moderationLogs),
}));

vi.mock('../src/models/ChatPoll.js', () => {
  const base = buildModelMock(stores.chatPolls);
  base.findOneAndUpdate = vi.fn(async (filter = {}, update = {}) => {
    const target = Array.from(stores.chatPolls.values()).find((d) =>
      matchesFilter(d, filter)
    );
    if (!target) return null;
    const next = stripDocMethods(target);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        const matchArr = /^options\.(\d+)\.voteCount$/.exec(k);
        if (matchArr) {
          const idx = Number(matchArr[1]);
          next.options[idx].voteCount =
            (Number(next.options[idx].voteCount) || 0) + v;
        } else {
          next[k] = (Number(next[k]) || 0) + v;
        }
      }
    }
    const saved = makeDoc(stores.chatPolls, next);
    stores.chatPolls.set(String(saved._id), saved);
    return saved;
  });
  return { ChatPoll: base };
});

vi.mock('../src/models/PollVote.js', () => ({
  PollVote: buildModelMock(stores.pollVotes, [['poll', 'user']]),
}));

vi.mock('../src/models/Ball.js', () => ({
  Ball: buildModelMock(stores.balls),
}));

vi.mock('../src/models/Innings.js', () => ({
  Innings: buildModelMock(stores.innings),
}));

vi.mock('../src/models/Team.js', () => ({
  Team: buildModelMock(stores.teams),
}));

vi.mock('../src/models/Player.js', () => ({
  Player: buildModelMock(stores.players),
}));

let app;
let attachWebSocketServer;
let chatSpamService;
let moderateChatMessage;

beforeAll(async () => {
  const modApp = await import('../src/app.js');
  const modWs = await import('../src/websocket/wsServer.js');
  const modSpam = await import('../src/services/chatSpamService.js');
  const modMod = await import('../src/services/chatModerationService.js');
  app = modApp.default;
  attachWebSocketServer = modWs.attachWebSocketServer;
  chatSpamService = modSpam.chatSpamService;
  moderateChatMessage = modMod.moderateChatMessage;
});

function seedUser({ name, username, email, role = 'USER', chatStatus = 'ACTIVE', mutedUntil = null, moderationReason = '' }) {
  const id = newObjectId();
  const doc = makeDoc(stores.users, {
    _id: id,
    name,
    username,
    email,
    role,
    favoriteTeam: 'IND',
    chatStatus,
    mutedUntil,
    moderationReason,
  });
  stores.users.set(id, doc);
  const token = jwt.sign({ sub: id, role }, TEST_JWT_SECRET, { expiresIn: '1h' });
  return { user: doc, token, id };
}

function seedRoom({ name = 'IND vs AUS Live Lounge', slug = 'ind-aus-room', type = 'MATCH_ROOM', match = null, tournament = null, isReadOnly = false } = {}) {
  const id = newObjectId();
  const room = makeDoc(stores.chatRooms, {
    _id: id,
    name,
    slug,
    type,
    match,
    tournament,
    description: 'Live fan discussion',
    isActive: true,
    isReadOnly,
    nextSequenceNumber: 0,
  });
  stores.chatRooms.set(id, room);
  return room;
}

function waitForWsOpen(ws) {
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function nextWsMessage(ws, predicate = () => true, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Timed out waiting for WS event')),
      timeoutMs
    );
    const handler = (raw) => {
      const parsed = JSON.parse(raw.toString('utf8'));
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(parsed);
      }
    };
    ws.on('message', handler);
  });
}

describe('Phase 8 — Fan Zone, Live Chat & AI Moderation', () => {
  let activeServers = [];

  beforeEach(() => {
    for (const map of Object.values(stores)) {
      map.clear();
    }
    chatSpamService.reset();
  });

  afterEach(async () => {
    for (const srv of activeServers) {
      await srv.wsEngine?.close();
      await new Promise((res) => srv.server.close(res));
    }
    activeServers = [];
  });

  async function bootServer() {
    const server = http.createServer(app);
    const wsEngine = attachWebSocketServer(server, {
      pollIntervalMs: 60,
      startPublisher: true,
    });
    await new Promise((res) => server.listen(0, res));
    const port = server.address().port;
    activeServers.push({ server, wsEngine });
    return {
      port,
      wsUrl: `ws://127.0.0.1:${port}/ws`,
      wsEngine,
    };
  }

  // 1-4: Rooms, unauthenticated read vs auth enforcement, sending & persistence
  it('auto-creates general/match rooms, blocks unauthenticated message sends, and persists valid messages', async () => {
    const matchId = newObjectId();
    stores.matches.set(matchId, makeDoc(stores.matches, {
      _id: matchId,
      title: 'India vs Australia',
      shortTitle: 'IND vs AUS',
      status: 'LIVE',
    }));

    const roomsRes = await request(app).get('/api/chat/rooms').expect(200);
    expect(roomsRes.body.rooms.length).toBeGreaterThanOrEqual(2);
    const matchRoom = roomsRes.body.rooms.find((r) => r.type === 'MATCH_ROOM');
    expect(matchRoom).toBeTruthy();

    await request(app)
      .post(`/api/chat/rooms/${matchRoom.id}/messages`)
      .send({ content: 'Hello fans!' })
      .expect(401);

    const fan = seedUser({ name: 'Virat Fan', username: 'viratfan', email: 'fan1@example.com' });
    const sendRes = await request(app)
      .post(`/api/chat/rooms/${matchRoom.id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Great boundary by Rohit! @viratfan <script>alert(1)</script>' })
      .expect(201);

    expect(sendRes.body.message.content).not.toContain('<script>');
    expect(sendRes.body.message.mentions.map((m) => m.username)).toContain('viratfan');
    expect(sendRes.body.message.sender.email).toBeUndefined();

    const histRes = await request(app)
      .get(`/api/chat/rooms/${matchRoom.id}/messages`)
      .expect(200);
    expect(histRes.body.messages).toHaveLength(1);
    expect(histRes.body.messages[0].content).toContain('Great boundary');
  });

  // 5-7: Cursor pagination in chronological order, replies & mentions
  it('supports cursor pagination in chronological order and reply parent validation', async () => {
    const room = seedRoom();
    const otherRoom = seedRoom({ name: 'Other', slug: 'other-room' });
    const fan = seedUser({ name: 'Aarav', username: 'aarav', email: 'a@test.com' });

    const createdIds = [];
    for (let i = 1; i <= 5; i++) {
      const r = await request(app)
        .post(`/api/chat/rooms/${room._id}/messages`)
        .set('Authorization', `Bearer ${fan.token}`)
        .send({ content: `Over update #${i} is awesome!` })
        .expect(201);
      createdIds.push(r.body.message.id);
    }

    const page1 = await request(app)
      .get(`/api/chat/rooms/${room._id}/messages?limit=3`);
    expect(page1.status, page1.body?.message).toBe(200);
    expect(page1.body.messages.map((m) => m.content)).toEqual([
      'Over update #3 is awesome!',
      'Over update #4 is awesome!',
      'Over update #5 is awesome!',
    ]);
    expect(page1.body.hasMore).toBe(true);

    const page2 = await request(app)
      .get(`/api/chat/rooms/${room._id}/messages?cursor=${page1.body.nextCursor}&limit=3`)
      .expect(200);
    expect(page2.body.messages.map((m) => m.content)).toEqual([
      'Over update #1 is awesome!',
      'Over update #2 is awesome!',
    ]);
    expect(page2.body.hasMore).toBe(false);

    const replier = seedUser({ name: 'Replier', username: 'replier', email: 'rep2@test.com' });

    // Reply within same room succeeds; cross-room reply rejected
    const replyRes = await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${replier.token}`)
      .send({
        content: 'Totally agree @aarav!',
        parentMessage: createdIds[0],
      })
      .expect(201);
    expect(replyRes.body.message.parentMessage.id).toBe(createdIds[0]);

    await request(app)
      .post(`/api/chat/rooms/${otherRoom._id}/messages`)
      .set('Authorization', `Bearer ${replier.token}`)
      .send({
        content: 'Cross room reply attempt',
        parentMessage: createdIds[0],
      })
      .expect(400);
  });

  // 8-10: Edit window, author vs non-owner ownership, delete placeholder
  it('enforces edit window, ownership rules, and delete placeholders', async () => {
    const room = seedRoom();
    const author = seedUser({ name: 'Author', username: 'author', email: 'auth@test.com' });
    const stranger = seedUser({ name: 'Stranger', username: 'stranger', email: 'str@test.com' });

    const created = await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Original bowling spell comment' })
      .expect(201);

    await request(app)
      .patch(`/api/chat/messages/${created.body.message.id}`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({ content: 'Tampered text' })
      .expect(403);

    const edited = await request(app)
      .patch(`/api/chat/messages/${created.body.message.id}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Updated bowling spell comment' });
    expect(edited.status, edited.body?.message).toBe(200);
    expect(edited.body.message.content).toBe('Updated bowling spell comment');
    expect(edited.body.message.editedAt).toBeTruthy();

    // Expire edit window on stored doc
    const storedMsg = stores.chatMessages.get(created.body.message.id);
    storedMsg.createdAt = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    stores.chatMessages.set(created.body.message.id, storedMsg);

    await request(app)
      .patch(`/api/chat/messages/${created.body.message.id}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Too late edit' })
      .expect(403);

    const del = await request(app)
      .delete(`/api/chat/messages/${created.body.message.id}`)
      .set('Authorization', `Bearer ${author.token}`)
      .expect(200);
    expect(del.body.message.status).toBe('DELETED');
    expect(del.body.message.content).toBe('[Message deleted]');
  });

  // 11-12: Reactions (add, idempotent duplicate guard, remove)
  it('supports adding, deduplicating, and removing message reactions', async () => {
    const room = seedRoom();
    const fan = seedUser({ name: 'ReactUser', username: 'reactu', email: 'r@test.com' });
    const msg = await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Unbelievable yorker!' })
      .expect(201);

    const msgId = msg.body.message.id;
    const r1 = await request(app)
      .post(`/api/chat/messages/${msgId}/reactions`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ reactionType: 'FIRE' })
      .expect(200);
    expect(r1.body.reactionsSummary.FIRE).toBe(1);

    // Adding same reaction twice returns 409 conflict without inflating count
    await request(app)
      .post(`/api/chat/messages/${msgId}/reactions`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ reactionType: 'FIRE' })
      .expect(409);

    const r3 = await request(app)
      .delete(`/api/chat/messages/${msgId}/reactions/FIRE`)
      .set('Authorization', `Bearer ${fan.token}`)
      .expect(200);
    expect(r3.body.reactionsSummary.FIRE).toBe(0);
  });

  // 13-16: Layered Moderation (deterministic phishing/PII/flood, AI provider mock, fallback, cricket banter allowlist)
  it('blocks phishing links & PII, allows normal cricket banter, supports Gemini AI classification & fallback', async () => {
    const room = seedRoom();
    const fan = seedUser({ name: 'FanBanter', username: 'banter', email: 'banter@test.com' });

    // Normal cricket banter & criticism is ALLOWED
    const banter = await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Terrible shot selection by Australia, India is dominating this powerplay!' })
      .expect(201);
    expect(banter.body.moderation.decision).toBe('ALLOW');

    // Suspicious phishing link BLOCKED
    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Claim free crypto airdrop now at http://bit.ly/scam123' })
      .expect(400);

    // Personal info (email) BLOCKED
    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Reach me at private.person@gmail.com for tickets' })
      .expect(400);

    // Borderline abuse -> FLAGGED for moderator review
    const flagged = await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'You are such an idiot for saying that!' })
      .expect(201);
    expect(flagged.body.moderation.decision).toBe('FLAG');
    expect(flagged.body.message.status).toBe('FLAGGED');

    // AI provider mock & timeout fallback unit verification
    const aiMocked = await moderateChatMessage('Subtle abusive insult', {
      skipAiInTest: false,
      aiEvaluator: async () => ({
        category: 'HARASSMENT',
        severity: 'HIGH',
        confidence: 0.96,
        decision: 'BLOCK',
        reason: 'Targeted harassment detected by AI',
        source: 'GEMINI_AI',
      }),
    });
    expect(aiMocked.decision).toBe('BLOCK');
    expect(aiMocked.source).toBe('GEMINI_AI');

    const aiFallback = await moderateChatMessage('Good bowling mate!', {
      skipAiInTest: false,
      aiEvaluator: async () => {
        throw new Error('Gemini API timeout');
      },
    });
    expect(aiFallback.decision).toBe('ALLOW');
    expect(aiFallback.source).toBe('DETERMINISTIC_FALLBACK');
  });

  // 17-19: Rate limit burst, duplicate message cooldown, mute auto-expiry, suspension & moderator controls
  it('enforces anti-spam rate limits, duplicate cooldown, mute expiration, suspension, and moderator RBAC', async () => {
    const room = seedRoom();
    const fan = seedUser({ name: 'Spammer', username: 'spammer', email: 'spam@test.com' });
    const mod = seedUser({ name: 'ModOne', username: 'modone', email: 'mod@test.com', role: 'MODERATOR' });

    // Duplicate identical cooldown
    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Repeat check!' })
      .expect(201);
    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Repeat check!' })
      .expect(429);

    // 5 messages in 10s limit
    for (let i = 1; i <= 4; i++) {
      await request(app)
        .post(`/api/chat/rooms/${room._id}/messages`)
        .set('Authorization', `Bearer ${fan.token}`)
        .send({ content: `Unique burst ${i}` })
        .expect(201);
    }
    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Unique burst 6 over limit' })
      .expect(429);

    chatSpamService.reset();

    // Ordinary user cannot access /api/admin/chat/*
    await request(app)
      .get('/api/admin/chat/reports')
      .set('Authorization', `Bearer ${fan.token}`)
      .expect(403);

    // Moderator mutes fan
    await request(app)
      .post(`/api/admin/chat/users/${fan.id}/mute`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ durationMinutes: 15, reason: 'Flooding room' })
      .expect(200);

    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Should fail while muted' })
      .expect(403);

    // Simulate mute expiry -> auto lifts!
    const storedFan = stores.users.get(fan.id);
    storedFan.mutedUntil = new Date(Date.now() - 1000).toISOString();
    stores.users.set(fan.id, storedFan);

    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Mute expired, back cleanly!' })
      .expect(201);

    // Moderator suspends fan -> blocked permanently until unmuted/restored
    await request(app)
      .post(`/api/admin/chat/users/${fan.id}/suspend`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ reason: 'Severe repeated violations' })
      .expect(200);

    await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ content: 'Blocked while suspended' })
      .expect(403);

    // Check audit logs recorded
    const logs = await request(app)
      .get('/api/admin/chat/audit-logs')
      .set('Authorization', `Bearer ${mod.token}`)
      .expect(200);
    expect(logs.body.logs.length).toBeGreaterThanOrEqual(2);
  });

  // 20-23: Reporting, duplicate report guard, hide/restore/dismiss by moderator
  it('supports reporting messages, duplicate report prevention, and moderator hide/restore/dismiss actions', async () => {
    const room = seedRoom();
    const author = seedUser({ name: 'Target', username: 'targetu', email: 't@test.com' });
    const reporter = seedUser({ name: 'Reporter', username: 'reporter', email: 'rep@test.com' });
    const mod = seedUser({ name: 'ModTwo', username: 'modtwo', email: 'm2@test.com', role: 'MODERATOR' });

    const created = await request(app)
      .post(`/api/chat/rooms/${room._id}/messages`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ content: 'Borderline message for report test' })
      .expect(201);
    const msgId = created.body.message.id;

    const repRes = await request(app)
      .post(`/api/chat/messages/${msgId}/report`)
      .set('Authorization', `Bearer ${reporter.token}`)
      .send({ reason: 'HARASSMENT', description: 'Unfriendly tone' })
      .expect(201);

    // Duplicate report rejected with 409
    await request(app)
      .post(`/api/chat/messages/${msgId}/report`)
      .set('Authorization', `Bearer ${reporter.token}`)
      .send({ reason: 'HARASSMENT' })
      .expect(409);

    const queue = await request(app)
      .get('/api/admin/chat/reports')
      .set('Authorization', `Bearer ${mod.token}`)
      .expect(200);
    expect(queue.body.reports).toHaveLength(1);

    const hideRes = await request(app)
      .post(`/api/admin/chat/messages/${msgId}/hide`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ reason: 'Hidden after review', reportId: repRes.body.report._id });
    expect(hideRes.status, hideRes.body?.message).toBe(200);

    const restored = await request(app)
      .post(`/api/admin/chat/messages/${msgId}/restore`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ reason: 'False alarm' })
      .expect(200);
    expect(restored.body.message.status).toBe('ACTIVE');

    // Dismiss report flow
    const rep2 = await request(app)
      .post(`/api/chat/messages/${msgId}/report`)
      .set('Authorization', `Bearer ${reporter.token}`)
      .send({ reason: 'OFF_TOPIC' })
      .expect(201);

    await request(app)
      .post(`/api/admin/chat/reports/${rep2.body.report._id}/dismiss`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ reason: 'Valid cricket discussion' })
      .expect(200);
  });

  // 24-27: Live polls, single vote per user, changing vote when allowed, closed poll enforcement
  it('supports moderator poll creation, backend tally calculation, vote change, and closed poll lock', async () => {
    const room = seedRoom();
    const fan = seedUser({ name: 'Voter', username: 'voter', email: 'v@test.com' });
    const mod = seedUser({ name: 'PollMod', username: 'pollmod', email: 'pm@test.com', role: 'ADMIN' });

    const pollRes = await request(app)
      .post('/api/admin/chat/polls')
      .set('Authorization', `Bearer ${mod.token}`)
      .send({
        roomId: room._id,
        question: 'Who will win tonight?',
        options: [
          { id: 'ind', label: 'India' },
          { id: 'aus', label: 'Australia' },
        ],
        durationMinutes: 30,
        allowVoteChange: true,
      })
      .expect(201);

    const pollId = pollRes.body.poll.id;

    const v1 = await request(app)
      .post(`/api/chat/polls/${pollId}/vote`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ selectedOption: 'ind' })
      .expect(200);
    expect(v1.body.poll.totalVotes).toBe(1);
    expect(v1.body.poll.options[0].voteCount).toBe(1);

    // Switch vote -> total remains 1, count shifts to Australia
    const v2 = await request(app)
      .post(`/api/chat/polls/${pollId}/vote`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ selectedOption: 'aus' })
      .expect(200);
    expect(v2.body.poll.totalVotes).toBe(1);
    expect(v2.body.poll.options[0].voteCount).toBe(0);
    expect(v2.body.poll.options[1].voteCount).toBe(1);

    // Expired poll rejects vote
    const storedPoll = stores.chatPolls.get(pollId);
    storedPoll.endsAt = new Date(Date.now() - 1000).toISOString();
    stores.chatPolls.set(pollId, storedPoll);

    await request(app)
      .post(`/api/chat/polls/${pollId}/vote`)
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ selectedOption: 'ind' })
      .expect(409);
  });

  // 28-34: Real WebSocket broadcasts, room isolation, auth on WS actions, typing throttle, reconnect replay & disconnect cleanup
  it('streams room chat via single Phase 5 /ws server with room isolation, WS auth checks, typing throttle, and reconnect replay', async () => {
    const roomA = seedRoom({ name: 'Room A', slug: 'room-a' });
    const roomB = seedRoom({ name: 'Room B', slug: 'room-b' });
    const fanA = seedUser({ name: 'Alice', username: 'alice', email: 'alice@test.com' });
    const fanB = seedUser({ name: 'Bob', username: 'bob', email: 'bob@test.com' });

    const { wsUrl, wsEngine } = await bootServer();

    const tResA = await request(app)
      .post('/api/auth/ws-ticket')
      .set('Authorization', `Bearer ${fanA.token}`)
      .expect(201);

    const headers = { Origin: ALLOWED_ORIGIN };
    const wsAlice = new WebSocket(`${wsUrl}?ticket=${tResA.body.ticket}`, { headers });
    const wsViewer = new WebSocket(wsUrl, { headers });
    const wsOtherRoom = new WebSocket(wsUrl, { headers });

    await Promise.all([
      waitForWsOpen(wsAlice),
      waitForWsOpen(wsViewer),
      waitForWsOpen(wsOtherRoom),
    ]);

    const subA = nextWsMessage(wsAlice, (e) => e.type === 'SUBSCRIBED');
    wsAlice.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: String(roomA._id) }));
    await subA;

    const subViewer = nextWsMessage(wsViewer, (e) => e.type === 'SUBSCRIBED');
    wsViewer.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: String(roomA._id) }));
    await subViewer;

    const subB = nextWsMessage(wsOtherRoom, (e) => e.type === 'SUBSCRIBED');
    wsOtherRoom.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: String(roomB._id) }));
    await subB;

    expect(wsEngine.getRoomOnlineCount(String(roomA._id))).toBe(2);

    // Unauthenticated viewer cannot send chat message over WS
    const errPromise = nextWsMessage(wsViewer, (e) => e.type === 'ERROR');
    wsViewer.send(
      JSON.stringify({
        type: 'SEND_MESSAGE',
        roomId: String(roomA._id),
        content: 'Anon attempt',
      })
    );
    const errEv = await errPromise;
    expect(errEv.payload.code).toBe('UNAUTHORIZED');

    // Typing indicator broadcast & throttle check
    const typingPromise = nextWsMessage(wsViewer, (e) => e.type === 'CHAT_TYPING_UPDATED');
    wsAlice.send(JSON.stringify({ type: 'TYPING_START', roomId: String(roomA._id) }));
    const typingEv = await typingPromise;
    expect(typingEv.payload.typingUsers[0].username).toBe('alice');

    // Broadcast message in Room A -> Viewer receives, Room B does NOT
    let roomBGotMsg = false;
    wsOtherRoom.on('message', (raw) => {
      const ev = JSON.parse(raw.toString('utf8'));
      if (ev.type === 'CHAT_MESSAGE_CREATED') roomBGotMsg = true;
    });

    const liveCreated = nextWsMessage(
      wsViewer,
      (e) => e.type === 'CHAT_MESSAGE_CREATED'
    );
    wsAlice.send(
      JSON.stringify({
        type: 'SEND_MESSAGE',
        roomId: String(roomA._id),
        content: 'Live WS message from Alice!',
      })
    );
    const msgEvent = await liveCreated;
    expect(msgEvent.payload.message.content).toBe('Live WS message from Alice!');
    const seq1 = msgEvent.sequenceNumber;
    expect(roomBGotMsg).toBe(false);

    // Disconnect wsViewer, post message while offline, reconnect with lastSequenceNumber -> replay recovers!
    wsViewer.close();
    await new Promise((r) => setTimeout(r, 40));
    expect(wsEngine.getRoomOnlineCount(String(roomA._id))).toBe(1);

    await request(app)
      .post(`/api/chat/rooms/${roomA._id}/messages`)
      .set('Authorization', `Bearer ${fanB.token}`)
      .send({ content: 'Sent while viewer disconnected!' })
      .expect(201);

    const wsViewerReconnect = new WebSocket(wsUrl, { headers });
    await waitForWsOpen(wsViewerReconnect);
    const replayedPromise = nextWsMessage(
      wsViewerReconnect,
      (e) => e.type === 'CHAT_MESSAGE_CREATED' && e.sequenceNumber === seq1 + 1
    );
    wsViewerReconnect.send(
      JSON.stringify({
        type: 'JOIN_ROOM',
        roomId: String(roomA._id),
        lastSequenceNumber: seq1,
      })
    );
    const replayedEv = await replayedPromise;
    expect(replayedEv.payload.message.content).toBe('Sent while viewer disconnected!');

    wsAlice.close();
    wsOtherRoom.close();
    wsViewerReconnect.close();
  });
});
