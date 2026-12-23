# Krikbuzz Live — Backend Status Report

**Updated:** 2026-12-23  
**Current Phase:** Phase 5 — Real-Time WebSocket Engine (Complete)

---

## 1. Completed Work

### Phases 1–4 (Preserved & Verified)
- Express foundation, Helmet, CORS, Morgan, rate limiting, Zod env config, MongoDB Atlas connection (`mongoose`), `/api/health`, centralized error handler, graceful shutdown.
- `User` model, JWT auth, RBAC (`USER`, `SCORER`, `ADMIN`), `/api/auth/*`, `/api/users/me`.
- Cricket entities (`Team`, `Player`, `Match`, `Innings`, `Ball`, `ScoringAudit`), atomic scoring service, non-destructive undo, and Match Centre scorecard/commentary integration.

### Phase 5 — Real-Time WebSocket Engine, Transactional Outbox & Replay
- **WebSocket Server & Authentication**:
  - [wsServer.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/websocket/wsServer.js) attached directly to the shared Express HTTP server in [server.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/server.js) at `WS_PATH` (`/ws`), enforcing `Origin` checks, max connections (`1000`), max payload (`16 KiB`), Zod client schema validation (`wsValidators.js`), heartbeat ping/pong, and clean shutdown.
  - Short-lived single-use WebSocket ticket issuance via `POST /api/auth/ws-ticket` ([WsTicket.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/models/WsTicket.js), [wsTicketService.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/services/wsTicketService.js)); rejects `?token=`/`?jwt=` query parameters.
- **Transactional Outbox & Reliable Publisher**:
  - [OutboxEvent.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/models/OutboxEvent.js) & [outboxHelper.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/utils/outboxHelper.js) persist `PENDING` events atomically inside `submitDelivery`, `undoLastDelivery`, `updateMatch`, `createInnings`, and `updateInnings` transactions.
  - [outboxPublisher.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/websocket/outboxPublisher.js) publishes strictly in ascending per-match `sequenceNumber` order AFTER database commit (`notifyOutboxCommitted()`), retries transient failures without letting sequence `N+1` jump past failed `N`, deduplicates `eventId`, and logs metrics via [wsMetrics.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/src/websocket/wsMetrics.js).
- **Race-Free Subscription, Replay & Snapshot Recovery**:
  - Installs per-match live buffering prior to reading the committed sequence watermark, streams `REPLAY_STARTED` -> contiguous missed `OutboxEvent` batches -> `REPLAY_COMPLETED` -> buffered live events `> watermark` -> `SUBSCRIBED`, and falls back to authoritative `MATCH_SNAPSHOT` whenever no sequence is supplied or history contains a gap.
- **Frontend WebSocket & Live UI Integration**:
  - Upgraded [useLiveSocket.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/hooks/useLiveSocket.js) with `CONNECTING`/`CONNECTED`/`RECONNECTING`/`DISCONNECTED` states, exponential backoff with jitter, heartbeat/stale checks, duplicate `eventId`/sequence filtering, sequence-gap recovery, and [LiveStatusBadge.jsx](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/components/common/LiveStatusBadge.jsx) (`Live` / `Reconnecting` / `Offline`).
  - Integrated real-time updates across [MatchCentrePage.jsx](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/pages/MatchCentrePage.jsx), [ScoreboardHeader.jsx](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/components/match-centre/ScoreboardHeader.jsx), [LiveMatchesPage.jsx](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/pages/LiveMatchesPage.jsx), [HomePage.jsx](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/pages/HomePage.jsx), and [HeroMatchSection.jsx](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/components/home/HeroMatchSection.jsx) via [matchService.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/services/matchService.js).
- **Documentation**: Created [WEBSOCKET.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/docs/WEBSOCKET.md) and updated [README.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/README.md).

---

## 2. Verification Results

| Suite | Command | Result |
| --- | --- | --- |
| **Backend Tests** | `cd backend && npm test` | **Passed** — 7 test files, **40/40 tests passed** (`websocketEngine.test.js`: 5 suites covering all 18 Phase 5 scenarios; `scoringEngine.test.js`: 4; `scoringApi.test.js`: 6; `matchesAndAdmin.test.js`: 7; `auth.test.js`: 12; `healthAndApp.test.js`: 3; `databaseAndServer.test.js`: 3) |
| **Frontend Tests** | `cd frontend && npm test` | **Passed** — 7 test files, **12/12 tests passed** (includes `useLiveSocket.test.jsx` & `matchServiceAdapter.test.js`) |
| **Frontend Linter** | `cd frontend && npm run lint` | **Passed** — `oxlint` 0 warnings, 0 errors across 65 files |
| **Frontend Build** | `cd frontend && npm run build` | **Passed** — `vite build` succeeded |

---

## 3. Known Limitations & Pending Work

- **Multi-Instance Horizontal Scaling**: Room broadcasts use in-memory `Map<matchId, Set<WebSocket>>` within one Node process; multi-instance fan-out requires plugging a Redis Pub/Sub adapter into `outboxPublisher`.
- **Test Database Isolation**: Automated backend suites run against stateful transactional mocks rather than a live MongoDB replica set in CI. Multi-browser manual verification requires starting backend + frontend with a configured MongoDB Atlas URI.
- **Predictions, Leaderboard, Fan Zone & Ask AI (Phase 6+)**: Those frontend features remain on local mock services until their dedicated backend phases.
