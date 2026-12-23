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

