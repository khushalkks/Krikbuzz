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

