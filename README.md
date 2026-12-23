# Krikbuzz Live

> **Real-Time Cricket Match Centre, Ball-by-Ball Scoring Engine, Smart Predictions, Global Leaderboard, Live Fan Zone & Gemini AI Cricket Intelligence**

Krikbuzz Live is a full-stack real-time cricket broadcasting and community intelligence platform built as a modular `frontend/` + `backend/` monorepo across nine engineering phases. It pairs a **Daylight Studio** React 19 + Vite UI with an ES-module **Node.js + Express + MongoDB + native `ws` + Google Gemini (`@google/genai`)** backend engineered around atomic transactions, transactional Outbox event publishing, sequence-ordered WebSocket replay recovery, and strict authoritative score grounding.

---

## Table of Contents

1. [Platform Highlights (Phases 1–9)](#platform-highlights-phases-19)
2. [System Architecture & Visual Flowcharts](#system-architecture--visual-flowcharts)
   - [High-Level Platform Architecture](#high-level-platform-architecture)
   - [Atomic Scoring, Transactional Outbox & WebSocket Replay Flow](#atomic-scoring-transactional-outbox--websocket-replay-flow)
   - [Smart Over Prediction Lifecycle & Undo Reconciliation](#smart-over-prediction-lifecycle--undo-reconciliation)
   - [Fan Zone Layered Moderation & Real-Time Chat Flow](#fan-zone-layered-moderation--real-time-chat-flow)
   - [Gemini AI Cricket Intelligence & Grounding Pipeline](#gemini-ai-cricket-intelligence--grounding-pipeline)
   - [MongoDB Entity Relationship Map](#mongodb-entity-relationship-map)
3. [Technology Stack](#technology-stack)
4. [Complete Repository Structure](#complete-repository-structure)
5. [Core Domain Engines & Mathematical Formulas](#core-domain-engines--mathematical-formulas)
6. [Frontend Experience (Daylight Studio)](#frontend-experience-daylight-studio)
7. [API Reference (REST & WebSocket `/ws`)](#api-reference-rest--websocket-ws)
8. [Environment Configuration](#environment-configuration)
9. [Getting Started & Development Commands](#getting-started--development-commands)
10. [Security, Grounding & Scalability Architecture](#security-grounding--scalability-architecture)
11. [Verification Results (Tests, Linter & Build)](#verification-results-tests-lint--build)
12. [Deep-Dive Technical Documentation](#deep-dive-technical-documentation)

---

## Platform Highlights (Phases 1–9)

| Phase | Subsystem | Key Capabilities |
| --- | --- | --- |
| **Phase 1** | **Backend Foundation** | Express app, Helmet, CORS, Morgan HTTP logging, rate limiting, Zod environment validation, MongoDB Atlas (`mongoose`), `/api/health`, centralized error handling, graceful `SIGINT`/`SIGTERM` shutdown. |
| **Phase 2** | **Auth & RBAC** | `User` schema with 12-round `bcryptjs` password hashing, stateless JWT authentication, `USER` / `SCORER` / `MODERATOR` / `ADMIN` RBAC, CLI admin seeding, `AuthProvider` & `ProtectedRoute`. |
| **Phase 3** | **Match Management** | `Team`, `Player`, `Match`, and `Innings` schemas with relational validation, status transition rules, filters/pagination, `/api/users/me` profile persistence, and idempotent `seed:matches`. |
| **Phase 4** | **Ball-by-Ball Scoring Engine** | `Ball` & `ScoringAudit` schemas, idempotency keys, wide/no-ball/bye/leg-bye/penalty accounting, dismissal-specific bowler wickets, strike rotation, live scorecard computation, and non-destructive undo. |
| **Phase 5** | **WebSocket & Outbox Engine** | Single shared HTTP + `/ws` server, short-lived single-use `WsTicket` exchange, post-commit `OutboxEvent` publisher, sequence-gap detection, buffered live handoff, and automatic reconnect replay. |
| **Phase 6** | **Smart Prediction Engine** | Over-by-over predictions (`0-5`, `6-10`, `11+`), server-authoritative opening/locking/settlement (`+10 pts`), automatic next-over creation, streaks & accuracy stats, and undo/correction settlement reversal. |
| **Phase 7** | **Leaderboard & Achievements** | Competition ranking across **Global**, **Weekly (UTC)**, **Monthly (UTC)**, **Tournament**, and **Match-wise** boards, caller rank lookup outside Top 100, TTL cache invalidation, and 10 milestone badges. |
| **Phase 8** | **Fan Zone & AI Moderation** | Match/Tournament/General rooms, cursor-paginated history, replies & `@mentions`, 6 reactions, live polls, sliding-window anti-spam, deterministic + Gemini moderation, and Moderator Studio RBAC. |
| **Phase 9** | **AI Cricket Intelligence** | `@google/genai` integration grounded strictly in `MatchContextBuilder`, prioritized async ball commentary with restart recovery, Ask the Match Q&A with prompt-injection defense, summaries, tactical turning points, and deterministic fallback. |

---

## System Architecture & Visual Flowcharts

### High-Level Platform Architecture

```mermaid
flowchart LR
  User["Browser Client (React 19 + Vite)"] -->|"HTTPS JSON (Bearer JWT in sessionStorage)"| ApiClient["frontend/src/services/apiClient.js"]
  User -->|"Single /ws Stream (useLiveSocket + WsTicket)"| WsServer["backend/src/websocket/wsServer.js"]

  ApiClient -->|"Helmet + CORS + Morgan + Rate Limiters"| ExpressApp["backend/src/app.js"]
  ExpressApp --> Routers["API Routers (/api/*)"]
  Routers --> Middleware["Zod Validation + authenticateUser + authorizeRoles"]
  Middleware --> Controllers["Thin Controllers"]

  Controllers --> CoreServices["Match, Scoring, Prediction, Leaderboard & Chat Services"]
  Controllers --> AIModule["AI Intelligence Module (backend/src/modules/ai)"]

  CoreServices -->|"Atomic MongoDB Sessions"| MongoDB[("MongoDB Atlas")]
  CoreServices -->|"Enqueue Post-Commit Events"| Outbox["OutboxEvent Collection"]
  Outbox -->|"Strict Per-Match & Per-Room Ordering"| Publisher["Outbox Publisher"]
  Publisher -->|"Fan-Out Envelopes"| WsServer

  CoreServices -.->|"Post-Commit Hook"| CommentaryJob["Async AI Commentary Queue"]
  CommentaryJob -->|"Grounded Telemetry"| AIModule
  AIModule -->|"Timeout + Retry Adapter"| Gemini["Google Gemini API (@google/genai)"]
  AIModule -->|"Fallback Templates"| Fallback["Deterministic Fallback Engine"]
```

---

### Atomic Scoring, Transactional Outbox & WebSocket Replay Flow

Every live delivery guarantees that **MongoDB remains the single source of truth**, `OutboxEvent` records commit atomically inside the same database transaction, and WebSocket viewers recover cleanly without losing or duplicating events across disconnects.

```mermaid
sequenceDiagram
  autonumber
  participant Scorer as "Admin / Scorer"
  participant API as "POST .../balls"
  participant DB as "MongoDB Transaction"
  participant Outbox as "Outbox Publisher"
  participant WS as "/ws Engine"
  participant AI as "AI Commentary Job"
  participant Viewer as "Viewer Browser"

  Scorer->>API: "Submit delivery + Idempotency-Key"
  API->>DB: "Validate match/innings/players, allocate Match.nextSequenceNumber"
  DB->>DB: "Save Ball + Innings aggregates + ScoringAudit + OutboxEvent (PENDING)"
  DB-->>API: "Transaction Committed"
  API-->>Scorer: "201 Created (Authoritative Ball & Scorecard)"

  API->>Outbox: "notifyOutboxCommitted()"
  API--)AI: "scheduleBallCommentaryJob() (Non-blocking)"

  Outbox->>WS: "Publish BALL_RECORDED (seq N)"
  WS-->>Viewer: "Broadcast envelope (Deduplicated by eventId)"

  Note over Viewer,WS: "Viewer reconnects with lastSequenceNumber = N-3"
  Viewer->>WS: "SUBSCRIBE_MATCH (lastSequenceNumber: N-3)"
  WS->>WS: "Register live buffer BEFORE replay query"
  WS-->>Viewer: "REPLAY_STARTED -> Events N-2..N -> REPLAY_COMPLETED -> Drain Buffer"

  AI->>DB: "Save AICommentary + OutboxEvent (AI_COMMENTARY_CREATED)"
  AI->>Outbox: "notifyOutboxCommitted()"
  Outbox->>WS: "Broadcast AI_COMMENTARY_CREATED (ballSequenceNumber: N)"
```

---

### Smart Over Prediction Lifecycle & Undo Reconciliation

Predictions never trust browser countdown timers or client-supplied point totals. Every over round transitions atomically and reverses safely if an umpire/scorer undoes or corrects a ball later.

```mermaid
flowchart TD
  Start(["Live Innings Advances"]) --> AutoOpen["Auto-create PredictionRound for Target Over (OPEN)"]
  AutoOpen --> Submit["Authenticated Users Submit or Edit Bucket: 0_5 | 6_10 | 11_PLUS"]
  Submit --> LockCheck{"First Delivery of Target Over Bowled or locksAt Reached?"}
  LockCheck -- "No" --> Submit
  LockCheck -- "Yes" --> Locked["Transition Round to LOCKED (Reject Late Writes)"]
  Locked --> OverDone{"6 Legal Deliveries Completed?"}
  OverDone -- "Innings Ended Early" --> Cancelled["Mark Round CANCELLED & Void Predictions (Streak Unchanged)"]
  OverDone -- "Yes" --> Settle["Sum Actual Over Runs (Batter + Wides + No-Balls + Byes + Leg-Byes + Penalty)"]
  Settle --> Award["Award +10 Points Atomically, Update Streaks, Accuracy & Cache, Emit Outbox Events"]
  Award --> Achievements["Evaluate 10 Achievement Badges Idempotently"]
  Achievements --> Correction{"Ball Undone or Corrected Later?"}
  Correction -- "Yes" --> Reverse["PredictionSettlement Audit: Reverse Prior Delta & Re-settle or Void Cleanly"]
  Correction -- "No" --> End(["Settled Record Finalized"])
```

---

### Fan Zone Layered Moderation & Real-Time Chat Flow

```mermaid
flowchart LR
  Input["User Message / Reaction / Vote"] --> Auth["JWT / WsTicket + User chatStatus Check"]
  Auth --> MuteExp{"Expired Mute?"}
  MuteExp -- "Yes" --> LiftMute["Auto-lift Mute to ACTIVE"]
  MuteExp -- "No, Active Mute or Suspended" --> Reject403["Reject 403 + Reason Banner"]
  LiftMute --> AntiSpam["Sliding-Window Guard (5/10s, 30/min, 15s Duplicate Cooldown, 500 chars)"]
  Auth -- "ACTIVE" --> AntiSpam
  AntiSpam -- "Exceeded" --> Reject429["Reject 429 + Retry Notice"]
  AntiSpam -- "Pass" --> Layer1["Layer 1: Strip HTML, Block Phishing Links, PII & Severe Threats; Allow Normal Banter"]
  Layer1 -- "BLOCK" --> AuditBlock["Log Audit + Reject 400"]
  Layer1 -- "ALLOW / FLAG" --> Layer2["Layer 2: Optional Server-Side Gemini Classification (1.8s Timeout + Fallback)"]
  Layer2 -- "FLAG / REVIEW" --> ModQueue["Save FLAGGED + Emit CHAT_MESSAGE_FLAGGED to Moderators"]
  Layer2 -- "ALLOW" --> Persist["Save ACTIVE ChatMessage + Atomic Room Sequence + Outbox"]
  Persist --> FanOut["Broadcast CHAT_MESSAGE_CREATED to Room Subscribers Only"]
```

---

### Gemini AI Cricket Intelligence & Grounding Pipeline

```mermaid
flowchart TD
  Trigger["Match Ball Committed OR User Question OR Summary/Insights Request"] --> AuthGuard{"Ask Question?"}
  AuthGuard -- "Yes" --> InjectionCheck["Prompt Injection & Rate-Limit Guard (10/min)"]
  InjectionCheck -- "Injection Detected" --> Refuse["Return Policy Refusal (Never Calls Gemini)"]
  InjectionCheck -- "Safe" --> ContextBuilder
  AuthGuard -- "No (Commentary / Summary / Analysis)" --> ContextBuilder["MatchContextBuilder: Read MongoDB Match, Innings, Balls (Max 24) & Scorecard"]

  ContextBuilder --> StaleCheck{"Commentary Lag > 8 Events?"}
  StaleCheck -- "Yes" --> MarkStale["Mark STALE (Prevent Outdated Commentary)"]
  StaleCheck -- "No" --> PriorityOrCache{"LOW Priority Ball or Cache Hit?"}

  PriorityOrCache -- "Hit / Low Priority" --> Deterministic["Return Cached Entry or Deterministic Cricket Template"]
  PriorityOrCache -- "Needs AI" --> GeminiCall["@google/genai Provider (Timeout + Token Limit + Bounded Retry)"]

  GeminiCall -- "Success" --> ConsistencyGuard{"Contradicts Actual Ball Outcome or Live Score?"}
  ConsistencyGuard -- "No" --> PersistAI["Persist AICommentary / AIConversation / AISummary + Emit Outbox"]
  ConsistencyGuard -- "Yes" --> Fallback["Reject Contradiction & Apply Authoritative Deterministic Fallback"]
  GeminiCall -- "Timeout / Quota / Error" --> Fallback
```

---

### MongoDB Entity Relationship Map

```mermaid
erDiagram
  User ||--o{ Prediction : submits
  User ||--o{ UserAchievement : unlocks
  User ||--o{ ChatMessage : sends
  User ||--o{ AIConversation : owns
  Team ||--o{ Player : rosters
  Tournament ||--o{ Match : organizes
  Match ||--|{ Innings : contains
  Innings ||--o{ Ball : records
  Match ||--o{ PredictionRound : opens
  PredictionRound ||--o{ Prediction : collects
  PredictionRound ||--o{ PredictionSettlement : audits
  Match ||--o{ OutboxEvent : streams
  Match ||--o{ AICommentary : narrates
  Match ||--o{ AISummaryRecord : summarizes
  ChatRoom ||--o{ ChatMessage : hosts
  ChatRoom ||--o{ ChatPoll : runs
  ChatMessage ||--o{ MessageReaction : receives
  ChatMessage ||--o{ MessageReport : flags
  ChatPoll ||--o{ PollVote : tallies
```

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend Core** | React `19.3.1`, Vite `8.4.5`, React Router DOM `7.18.8`, Tailwind CSS `3.4.19` |
| **UI, Motion & Charts** | Lucide React `1.94.0`, Framer Motion `15.0.3`, Recharts `3.11.3` |
| **Frontend Quality** | Vitest `5.1.2`, React Testing Library `16.3.3`, jsdom `29.1.1`, Oxlint `1.98.0` |
| **Backend Core** | Node.js (v20+, verified on `v22.13.0`), Express `4.21.2` (ES Modules) |
| **Database & Real-Time** | Mongoose `8.9.5` (MongoDB Atlas + transactions), native `ws` `8.18.0` |
| **AI Integration** | Official Google Gemini SDK `@google/genai` `3.12.0` (`gemini-2.5-flash`) |
| **Security & Validation** | Zod `3.24.1`, `jsonwebtoken` `9.0.2`, `bcryptjs` `2.4.3`, Helmet `8.0.0`, CORS `2.8.5`, `express-rate-limit` `7.5.0`, Morgan `1.10.0` |
| **Backend Testing** | Vitest `3.0.4`, Supertest `7.0.0` |

---

## Complete Repository Structure

```text
Criket/
├── README.md                                  # Master system overview, flowcharts, setup & API reference
├── BACKEND_STATUS.md                          # Verified completion report across Phases 1–9
├── FRONTEND_STATUS.md                         # Frontend audit & completion report
├── .gitignore                                 # Excludes .env, node_modules, dist (preserves .env.example)
├── frontend/
│   ├── index.html                             # Daylight Studio Google Fonts
│   ├── package.json
│   ├── tailwind.config.js                     # Pastel Daylight Studio tokens
│   ├── vite.config.js                         # Vite + Vitest jsdom setup
│   ├── .oxlintrc.json                         # Oxlint rules
│   └── src/
│       ├── App.jsx                            # Lazy routes, ErrorBoundary, AuthProvider, ProtectedRoute
│       ├── constants/routes.js
│       ├── context/                           # AuthContext.js, AuthProvider.jsx
│       ├── hooks/                             # useAuth, useAsyncData, useHomeData, useLiveSocket
│       ├── services/                          # apiClient, authService, matchService, communityService, newsService, mockData
│       ├── components/
│       │   ├── common/                        # Badge, BallChip, Button, Card, TeamFlag, Loaders, ErrorBoundary
│       │   ├── fanzone/                       # FanChatMessageItem, FanPollsCard, FanModerationPanel
│       │   ├── home/                          # LandingHero, FeatureDirectory, HeroMatchSection, LiveMatchCards, etc.
│       │   ├── layout/                        # Navbar, collapsible Sidebar (top X button), full-screen AppLayout
│       │   └── match-centre/                  # ScoreboardHeader, OverviewTab, ScorecardTab, CommentaryTab, AnalyticsTab, AiInsightsPanel
│       ├── pages/                             # HomePage, LiveMatchesPage, MatchCentrePage, PredictionsPage, LeaderboardPage, FanZonePage, AskAIPage, LoginPage, SignupPage, ProfilePage, NotFoundPage
│       └── test/                              # 10 Vitest + Testing Library integration suites
└── backend/
    ├── .env.example                           # Environment template (server, MongoDB, JWT, WS & AI flags)
    ├── package.json
    ├── README.md                              # Backend developer reference
    ├── docs/
    │   ├── WEBSOCKET.md                       # Outbox, ticket auth & replay contract
    │   ├── PREDICTIONS.md                     # Round lifecycle, settlement & undo reversal
    │   ├── LEADERBOARD.md                     # Competition ranking, UTC windows, caching & badges
    │   ├── FAN_ZONE.md                        # Chat rooms, cursor pagination, polls & layered moderation
    │   └── AI_CRICKET_INTELLIGENCE.md         # Gemini SDK, MatchContextBuilder, guardrails & fallback
    └── src/
        ├── app.js                             # Express middleware, CORS, Helmet, Morgan, rate limiters, routes
        ├── server.js                          # HTTP + WebSocket startup, pending AI job recovery, graceful shutdown
        ├── config/                            # env.js, database.js, gemini.js
        ├── constants/                         # appConstants.js, httpStatus.js
        ├── controllers/                       # auth, chat, health, innings, leaderboard, match, player, prediction, scoring, team, user
        ├── jobs/                              # aiCommentary.job.js
        ├── middleware/                        # authMiddleware, errorHandler, rateLimiter, validateRequest
        ├── models/                            # User, Team, Player, Match, Innings, Ball, ScoringAudit, OutboxEvent, WsTicket, PredictionRound, Prediction, PredictionSettlement, Tournament, Achievement, UserAchievement, ChatRoom, ChatMessage, MessageReaction, MessageReport, ChatModerationLog, ChatPoll, PollVote
        ├── modules/ai/                        # ai.routes, ai.controller, ai.service, ai.model, ai.validation, ai.constants, ai.context.builder, ai.commentary.service, ai.analysis.service, ai.conversation.service, ai.cache.service, ai.prompt.builder, ai.gemini.provider, ai.fallback.service
        ├── routes/                            # index, adminRoutes, authRoutes, chatRoutes, chatAdminRoutes, healthRoutes, leaderboardRoutes, matchRoutes, playerRoutes, predictionRoutes, teamRoutes, tournamentRoutes, achievementRoutes, userRoutes
        ├── scripts/                           # seedAdmin.js, seedMatches.js
        ├── services/                          # scoringEngine, scoringService, matchService, inningsService, predictionService, predictionSettlementService, leaderboardService, achievementService, tournamentService, chatService, chatModerationService, chatSpamService, chatPollService, chatAdminService, authService, userService, wsTicketService, healthService, teamService, playerService
        ├── utils/                             # ApiError, asyncHandler, jwt, objectId, outboxHelper, leaderboardCache, transaction
        ├── validators/                        # Zod schemas (auth, user, match, scoring, ws, prediction, leaderboard, chat)
        └── websocket/                         # wsServer.js, outboxPublisher.js, eventEnvelope.js, wsMetrics.js
```

---

## Core Domain Engines & Mathematical Formulas

### Cricket Scoring Rules (`scoringEngine.js`)
- **Legal Deliveries**: `NONE`, `BYE`, and `LEG_BYE` increment `legalBalls`; `WIDE`, `NO_BALL`, and `PENALTY` do not advance `legalBalls`.
- **Bowler Accounting**: Bowler concedes `batterRuns + wides/no-balls`. `BYE`, `LEG_BYE`, and `PENALTY` never charge the bowler's conceded runs. `BOWLED`, `CAUGHT`, `LBW`, `STUMPED`, and `HIT_WICKET` credit the bowler; `RUN_OUT` and `RETIRED_OUT` count toward team wickets only; `RETIRED_HURT` retires the batter without counting a team or bowler wicket.
- **Strike Rotation**: Rotates automatically on odd running runs and again at the end of every 6th legal delivery.
- **Authoritative Calculations** (zero-denominator guarded):
  - `Overs` = `floor(legalBalls / 6) + (legalBalls % 6) / 10`
  - `Current Run Rate (CRR)` = `(totalRuns / legalBalls) * 6`
  - `Batter Strike Rate` = `(batterRuns / ballsFaced) * 100`
  - `Bowler Economy` = `(bowlerConcededRuns / legalBallsBowled) * 6`
  - `Prediction Accuracy (%)` = `(correctPredictions / settledNonVoidPredictions) * 100`

### Leaderboard Ranking Tie-Breakers (`leaderboardService.js`)
Deterministic competition ranking (`1, 2, 2, 4`):
1. Higher **Total Prediction Points** (`points`)
2. Higher **Prediction Accuracy %** (`accuracyPercentage`)
3. Higher **Correct Predictions** (`correctPredictions`)
4. Earlier **Achievement Timestamp** (`lastPointsEarnedAt`)

---

## Frontend Experience (Daylight Studio)

- **Design Tokens**: Cool-mist porcelain background (`#F4F7FB`), elevated white cards (`#FFFFFF`), emerald primary (`#16A34A`), ocean blue (`#0284C7`), AI violet (`#7C3AED`), amber (`#D97706`), coral (`#E11D48`), italic `Instrument Serif` / `Playfair Display` accents, `Outfit` headings, `Plus Jakarta Sans` UI body, and `JetBrains Mono` (`tabular-nums`) scores.
- **Adaptive Workspace Layout**: Sticky top navbar, collapsible sidebar with top `X` close button, automatic full-screen workspace expansion when closed, and mobile bottom nav.
- **Single-Feature Pages**:
  - `/` (`HomePage`), `/live` (`LiveMatchesPage`), `/match/:matchId` (`MatchCentrePage` with Overview, Scorecard, AI-enhanced Commentary & Analytics + Turning Points), `/predictions` (`PredictionsPage` with live countdowns & streaks), `/leaderboard` (`LeaderboardPage` with Global/Weekly/Monthly/Tournament/Match tabs, podium & 10 achievements), `/fan-zone` (`FanZonePage` with multi-room WS chat, reactions, polls, typing & Moderation Studio), `/ask-ai` (`AskAIPage` with grounded Gemini Q&A, match selector & conversation persistence), `/login` & `/signup`, and `/profile` (`ProtectedRoute`).
- **Dual-Mode Operation**: Connects to REST + WebSocket backend when `VITE_API_BASE_URL` & `VITE_WS_URL` are configured, or falls back cleanly to isolated `mockData.js` services for standalone frontend evaluation.

---

## API Reference (REST & WebSocket `/ws`)

### REST Endpoints

| Domain | Public Read / User Endpoints | Admin / Moderator / Scorer Endpoints |
| --- | --- | --- |
| **Health & Auth** | `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/ws-ticket` | `GET /api/auth/admin-check` *(ADMIN)* |
| **Profile & Cricket** | `GET/PATCH /api/users/me`, `GET /api/teams`, `GET /api/teams/:teamId`, `GET /api/teams/:teamId/players`, `GET /api/players/:playerId`, `GET /api/matches`, `GET /api/matches/live`, `GET /api/matches/upcoming`, `GET /api/matches/:matchId`, `GET /api/matches/:matchId/innings`, `GET /api/matches/:matchId/scorecard` | `POST/PATCH/DELETE /api/admin/teams`, `/api/admin/players`, `/api/admin/matches`, `POST /api/admin/matches/:matchId/innings`, `PATCH /api/admin/innings/:inningsId` *(ADMIN)* |
| **Scoring Engine** | `GET /api/matches/:matchId/innings/:inningsId/balls`, `/scorecard`, `/summary` | `POST /api/admin/matches/:matchId/innings/:inningsId/balls`, `POST .../undo-last-ball` *(ADMIN, SCORER)* |
| **Predictions** | `GET /api/predictions/matches/:matchId/active`, `GET /api/predictions/rounds/:roundId`, `GET .../my-prediction`, `POST/PUT .../submit`, `GET /api/predictions/me/history`, `GET /api/predictions/me/stats` | `POST /api/admin/predictions/rounds`, `.../lock`, `.../settle`, `.../cancel` *(ADMIN)* |
| **Leaderboards & Badges** | `GET /api/leaderboard/global`, `/weekly`, `/monthly`, `/tournament/:tournamentId`, `/match/:matchId`, `/users/:userId`, `/me`, `/me/achievements`, `/me/history`, `/me/ranks`, `GET /api/tournaments`, `GET /api/achievements` | `POST/PATCH /api/admin/tournaments`, `/api/admin/achievements` *(ADMIN)* |
| **Fan Zone Chat** | `GET /api/chat/rooms`, `/rooms/:roomId`, `/rooms/:roomId/messages?cursor=&limit=30`, `/rooms/:roomId/polls`, `GET /api/chat/me/status`, `POST /api/chat/rooms/:roomId/messages`, `PATCH/DELETE /api/chat/messages/:messageId`, `POST/DELETE .../reactions`, `POST .../report`, `POST /api/chat/polls/:pollId/vote` | `GET /api/admin/chat/reports`, `/flagged`, `/audit-logs`, `POST /rooms`, `POST /polls`, `POST /messages/:id/hide`, `/restore`, `DELETE /messages/:id`, `POST /reports/:id/dismiss`, `POST /users/:id/mute`, `/unmute`, `/suspend` *(ADMIN, MODERATOR)* |
| **AI Intelligence** | `GET /api/ai/health`, `GET /api/ai/matches/:matchId/commentary`, `/commentary/latest`, `POST .../commentary/generate`, `POST .../ask`, `GET/POST .../conversations`, `GET/DELETE /api/ai/conversations/:conversationId`, `GET/POST .../summary`, `GET .../analysis`, `GET .../insights`, `GET .../players/:playerId/analysis`, `GET .../teams/:teamId/analysis` | — |

### WebSocket `/ws` Envelope & Events
Every frame follows `{ version: 1, type, eventId, matchId?, roomId?, sequenceNumber, timestamp, payload }`:
- **Client Messages**: `SUBSCRIBE_MATCH`, `UNSUBSCRIBE_MATCH`, `PING`, `JOIN_ROOM`, `LEAVE_ROOM`, `SEND_MESSAGE`, `EDIT_MESSAGE`, `DELETE_MESSAGE`, `ADD_REACTION`, `REMOVE_REACTION`, `TYPING_START`, `TYPING_STOP`, `SEND_POLL_VOTE`.
- **Server Events**: `MATCH_SNAPSHOT`, `SUBSCRIBED`, `UNSUBSCRIBED`, `REPLAY_STARTED`, `REPLAY_COMPLETED`, `BALL_RECORDED`, `BALL_CORRECTED`, `BALL_UNDONE`, `SCORE_UPDATED`, `INNINGS_STARTED`, `INNINGS_COMPLETED`, `MATCH_STATUS_CHANGED`, `PREDICTION_*` (7 events), `LEADERBOARD_UPDATED`, `USER_RANK_CHANGED`, `ACHIEVEMENT_UNLOCKED`, `TOURNAMENT_LEADERBOARD_UPDATED`, `CHAT_*` (15 events), `AI_COMMENTARY_CREATED`, `AI_COMMENTARY_UPDATED`, `AI_COMMENTARY_FAILED`, `ERROR`, `PONG`.

---

## Environment Configuration

### Backend (`backend/.env` copied from `backend/.env.example`)

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
WS_PATH=/ws
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
AI_ENABLED=true
AI_COMMENTARY_ENABLED=true
AI_ANALYSIS_ENABLED=true
AI_REQUEST_TIMEOUT_MS=15000
AI_MAX_OUTPUT_TOKENS=500
AI_CACHE_TTL_SECONDS=300
AI_MAX_QUESTIONS_PER_MINUTE=10
```

### Frontend (`frontend/.env`, optional for live integration)

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_WS_URL=ws://localhost:5000/ws
```

> Never configure `GEMINI_API_KEY` or `VITE_GEMINI*` in frontend environment variables. All Gemini SDK calls remain strictly server-side.

---

## Getting Started & Development Commands

### Prerequisites
- Node.js `v20+` (verified on `v22.13.0`)
- npm `v10+`
- MongoDB Atlas cluster (recommended with replica-set transactions enabled)

### 1. Start the Backend

```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGODB_URI, JWT_SECRET, and GEMINI_API_KEY in backend/.env
npm run dev
```

### 2. Provision Initial Admin & Seed Demo Fixtures (Optional)

```bash
cd backend
ADMIN_NAME="Studio Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="StrongPassword123" npm run seed:admin
npm run seed:matches
```

### 3. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser.

---

## Security, Grounding & Scalability Architecture

- **Zero Client Secrets**: Only the stateless JWT travels in `window.sessionStorage`; WebSocket authentication uses short-lived single-use SHA-256 hashed tickets minted via `POST /api/auth/ws-ticket` (long-lived JWTs in WS query parameters are rejected with `401`).
- **XSS & Prompt Injection Protection**: User chat messages and AI inputs strip raw HTML/control bytes and render as React text nodes (zero `dangerouslySetInnerHTML`); prompt-injection patterns are refused locally without reaching Gemini; AI score assertions contradicting DB state are rejected.
- **Read-Only AI Guarantee**: Gemini has zero write capability against scores, predictions, leaderboards, or moderation states, and `winProbabilityModelAvailable` remains `false` until a calibrated statistical model exists.
- **Single-Node Scalability Boundary**: In-memory TTL caches (`leaderboardCache`, `aiCacheService`), rate-limit windows (`chatSpamService`, `aiAskRateLimiter`), `setTimeout` commentary queue, and `/ws` room maps operate per backend node; multi-instance horizontal scaling requires Redis Pub/Sub, Redis counters, and a distributed queue.

---

## Verification Results (Tests, Linter & Build)

| Check | Command | Verified Result |
| --- | --- | --- |
| **Backend Automated Suite** | `cd backend && npm test` | **Passed** — `11/11` test files, **59/59 tests passed** (`auth`, `healthAndApp`, `databaseAndServer`, `matchesAndAdmin`, `scoringEngine`, `scoringApi`, `websocketEngine`, `predictions`, `leaderboard`, `fanZone`, `aiIntelligence`) |
| **Frontend Automated Suite** | `cd frontend && npm test` | **Passed** — `10/10` test files, **19/19 tests passed** (`authFlow`, `authValidation`, `useAsyncData`, `useLiveSocket`, `matchServiceAdapter`, `matchCentre`, `predictions`, `leaderboard`, `fanZone`, `aiIntelligence`) |
| **Frontend Static Linter** | `cd frontend && npm run lint` | **Passed** — `oxlint` `0` warnings, `0` errors across `72` files |
| **Frontend Production Build** | `cd frontend && npm run build` | **Passed** — `vite build` bundled `dist/` cleanly |
| **Backend Boot & Health** | `startServer` + `GET /api/ai/health` | **Passed** — `HTTP 200`, `status: "ok"`, `model: "gemini-2.5-flash"`, clean graceful shutdown |

---

## Deep-Dive Technical Documentation

- [backend/README.md](backend/README.md) — Backend installation, schema inventory & developer commands
- [backend/docs/WEBSOCKET.md](backend/docs/WEBSOCKET.md) — Phase 5 WebSocket protocol, ticket auth & outbox replay architecture
- [backend/docs/PREDICTIONS.md](backend/docs/PREDICTIONS.md) — Phase 6 over prediction rules, settlement & undo reversal
- [backend/docs/LEADERBOARD.md](backend/docs/LEADERBOARD.md) — Phase 7 competition ranking, UTC windows, caching & badge policy
- [backend/docs/FAN_ZONE.md](backend/docs/FAN_ZONE.md) — Phase 8 live chat rooms, cursor history, polls & layered moderation
- [backend/docs/AI_CRICKET_INTELLIGENCE.md](backend/docs/AI_CRICKET_INTELLIGENCE.md) — Phase 9 Gemini SDK setup, MatchContextBuilder, prompt guardrails & fallback engine
