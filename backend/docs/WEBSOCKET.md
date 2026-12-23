# Krikbuzz Live — WebSocket Engine Documentation (Phase 5)

## 1. Architecture Overview

The WebSocket engine (`ws`) attaches directly to the existing Express HTTP server (`backend/src/server.js`) on path `WS_PATH` (`/ws` by default). It uses room-based subscriptions (`matchId -> Set<WebSocket>`) backed by a transactional `OutboxEvent` collection (`backend/src/models/OutboxEvent.js`).

```text
Admin POST /balls or /undo-last-ball
  └── MongoDB Transaction (runInTransaction):
        ├── Match ($inc nextSequenceNumber)
        ├── Ball / ScoringAudit / Innings
        └── OutboxEvent (status: PENDING, sequenceNumber, eventId)
  └── After Commit -> notifyOutboxCommitted()
        └── outboxPublisher (strict ascending per-match sequence)
              ├── Broadcasts envelope to connected match room sockets
              └── Marks OutboxEvent status: PUBLISHED
```

---

## 2. Environment Variables

### Backend (`backend/.env.example`)
| Variable | Default | Purpose |
| --- | --- | --- |
| `WS_PATH` | `/ws` | WebSocket upgrade path on the shared Express HTTP server |
| `CLIENT_URL` | `http://localhost:5173` | Allowed `Origin` header(s) for WebSocket upgrades (comma-separated supported) |

### Frontend (`frontend/.env.example`)
| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_WS_URL` | `ws://localhost:5000/ws` | WebSocket endpoint used by `useLiveSocket` |

Never place `JWT_SECRET`, `MONGODB_URI`, or `GEMINI_API_KEY` in frontend environment variables.

---

## 3. Authentication & Security

- **Public viewers** connect to `/ws` without a ticket (`role: 'VIEWER'`) and can subscribe to live match updates.
- **Authenticated upgrades** obtain a short-lived (60s), single-use opaque ticket via `POST /api/auth/ws-ticket` (requires `Authorization: Bearer <JWT>`) and connect with `ws://.../ws?ticket=<opaque-ticket>`.
- Long-lived JWT query parameters (`?token=` or `?jwt=`) are explicitly rejected (`401 Unauthorized`).
- `Origin` header validation rejects unauthorized origins (`403 Forbidden`) prior to WebSocket upgrade.
- Connection cap (`1000`), max payload cap (`16 KiB`), strict Zod client message allowlist (`SUBSCRIBE_MATCH`, `UNSUBSCRIBE_MATCH`, `PING`), and server heartbeat ping/pong protect against abuse and memory leaks.

---

## 4. Standard Server Event Contract

Every server-emitted event conforms to:

```json
{
  "version": 1,
  "type": "BALL_RECORDED",
  "eventId": "match:665...:seq:101",
  "matchId": "665...",
  "sequenceNumber": 101,
  "timestamp": "2026-12-23T16:00:00.000Z",
  "payload": {}
}
```

Supported event types:
`MATCH_SNAPSHOT`, `SUBSCRIBED`, `UNSUBSCRIBED`, `BALL_RECORDED`, `BALL_CORRECTED`, `BALL_UNDONE`, `SCORE_UPDATED`, `INNINGS_STARTED`, `INNINGS_COMPLETED`, `MATCH_STATUS_CHANGED`, `REPLAY_STARTED`, `REPLAY_COMPLETED`, `ERROR`, `PING`, `PONG`.

---

## 5. Subscription, Replay & Race Prevention

Client subscription message:

```json
{
  "type": "SUBSCRIBE_MATCH",
  "matchId": "665000000000000000000010",
  "lastSequenceNumber": 100
}
```

Server execution sequence:
1. Verify `Match` exists (`ERROR` `MATCH_NOT_FOUND` otherwise).
2. Add socket to the match room AND enable per-match live buffering BEFORE querying DB state.
3. Capture latest committed `watermark` sequence (`max(Match.nextSequenceNumber, latest OutboxEvent.sequenceNumber)`).
4. If `lastSequenceNumber` is omitted or replay history is missing/non-contiguous, emit `MATCH_SNAPSHOT` (`sequenceNumber: watermark`).
5. Otherwise emit `REPLAY_STARTED`, stream contiguous `OutboxEvent` batches `(lastSequenceNumber < seq <= watermark)`, emit `REPLAY_COMPLETED`, drain buffered live events strictly with `seq > watermark`, deduplicate by `eventId`, and emit `SUBSCRIBED`.

---

## 6. Scaling & Limitations

- **Single-Instance vs. Multi-Instance**: In-memory room maps (`rooms`) notify clients connected to THIS Node.js process. Running multiple horizontal backend instances requires replacing local `publishEventFn` fan-out in `backend/src/websocket/outboxPublisher.js` with a Redis Pub/Sub adapter (reusing the same `OutboxEvent` sequence & replay contract).
- **Standalone MongoDB Fallback**: Full multi-document atomicity requires MongoDB replica sets (such as MongoDB Atlas). Without a replica set (`transaction.js`), operations execute sequentially and `OutboxEvent` still provides polling recovery, without multi-collection rollback guarantees.

---

## 7. Local & Manual Browser Testing

```powershell
# Automated backend tests (including 18-scenario Phase 5 WS suite)
cd backend; npm test

# Automated frontend tests & lint
cd frontend; npm test; npm run lint
```

### Manual Multi-Browser Verification
1. Set `PORT=5000`, `CLIENT_URL=http://localhost:5173`, `WS_PATH=/ws` in `backend/.env` and `VITE_API_BASE_URL=http://localhost:5000/api`, `VITE_WS_URL=ws://localhost:5000/ws` in `frontend/.env`.
2. Start backend (`cd backend; npm run dev`) and frontend (`cd frontend; npm run dev`).
3. Open the same live match in Browser A (Admin) and Browser B (Viewer).
4. Record a ball via `POST /api/admin/matches/:matchId/innings/:inningsId/balls`; verify Browser B updates immediately without page refresh.
5. Take Browser B offline in DevTools Network, record additional balls, then bring Browser B back online — verify `Reconnecting` -> `Live` transition and ordered replay of missed balls without duplicates.
6. Restart the backend process — verify Browser B reconnects cleanly via exponential backoff and recovers state via replay/snapshot.
