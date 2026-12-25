# Krikbuzz Live

> **Real-Time Cricket Match Centre, Ball-by-Ball Scoring Engine, Live Sportmonks Sync, Smart Predictions, Global Leaderboard, Live Fan Zone & Gemini AI Cricket Intelligence**

Krikbuzz Live is a full-stack real-time cricket broadcasting and community intelligence platform built as a modular `frontend/` + `backend/` monorepo. It pairs a **Daylight Studio** React 19 + Vite PWA UI with an ES-module **Node.js + Express + MongoDB + native `ws` + Google Gemini (`@google/genai`) + Sportmonks Cricket API** backend engineered around atomic transactions, transactional Outbox event publishing, sequence-ordered WebSocket replay recovery, and strict authoritative score grounding.

---

## Table of Contents

1. [Platform Capabilities](#platform-capabilities)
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
6. [Frontend Experience (Daylight Studio + PWA)](#frontend-experience-daylight-studio--pwa)
7. [API Reference (REST & WebSocket `/ws`)](#api-reference-rest--websocket-ws)
8. [Environment Configuration](#environment-configuration)
9. [Getting Started & Development Commands](#getting-started--development-commands)
10. [Production Deployment (Vercel + Render + Docker)](#production-deployment-vercel--render--docker)
11. [Security, Grounding & Scalability Architecture](#security-grounding--scalability-architecture)
12. [Verification Results (Tests, Linter & Build)](#verification-results-tests-lint--build)

---

## Platform Capabilities

| Subsystem | Key Capabilities |
| --- | --- |
| **Backend Core & Observability** | Express app, Helmet, multi-origin CORS, Morgan HTTP logging, `X-Request-Id` telemetry, rate limiting, Zod environment validation, MongoDB Atlas (`mongoose`), `/api/health`, admin diagnostics, graceful shutdown. |
| **Auth & RBAC** | `User` schema with 12-round `bcryptjs` password hashing, stateless JWT authentication (`/api/auth/signup`, `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/ws-ticket`), `USER` / `fan`, `SCORER`, `MODERATOR`, `ADMIN` RBAC, `AuthProvider` & `ProtectedRoute`. |
| **Match Management & Live Feeds** | `Team`, `Player`, `Match`, `Innings`, and `NewsArticle` schemas; **Sportmonks Cricket API v2.0** scheduler syncing live & upcoming international/league matches; always-live **`demo` Ball Simulator** looping every `2.5s` (`POST /api/matches/:id/simulate`). |
| **Ball-by-Ball Scoring Engine** | `Ball` & `ScoringAudit` schemas, idempotency keys, wide/no-ball/bye/leg-bye/penalty accounting, dismissal-specific bowler wickets, strike rotation, live scorecard computation, and non-destructive undo. |
| **WebSocket, Outbox & Redis Pub/Sub** | Shared HTTP + `/ws` server supporting both `SUBSCRIBE_MATCH` (single-use `WsTicket` exchange) and `/ws?matchId=<id>&since=<seq>` stream replay (`type: "ball"`, integer `seq`), post-commit `OutboxEvent` publisher, sequence-gap recovery, and optional **Redis Pub/Sub (`REDIS_URL`)** multi-instance fan-out. |
| **Smart Prediction Engine** | Next-over predictions (`0-5`, `6-10`, `11+`), server-authoritative opening/locking/settlement (**`+10`** exact bucket, **`+3`** adjacent bucket, **`0`** miss), single prediction enforcement per over, streaks & accuracy stats, and undo settlement reversal. |
| **Leaderboard & Achievements** | Deterministic competition ranking across **Global**, **Weekly (UTC)**, **Monthly (UTC)**, **Tournament**, and **Match-wise** boards, caller rank lookup outside Top 100, TTL cache invalidation, and 10 milestone badges. |
| **Fan Zone & AI Moderation** | Match/Tournament/General rooms, cursor-paginated history, replies & `@mentions`, 6 reactions, live polls, sliding-window anti-spam (`5` messages / `10s`), deterministic + Gemini moderation (**HTTP `422`** block on `/api/matches/:id/chat`), and Moderator Studio RBAC. |
| **Gemini AI Intelligence** | `@google/genai` grounded strictly in `MatchContextBuilder`, non-blocking per-ball commentary, automatic innings-break summary with highlights, Ask the Match Q&A with prompt-injection defense, tactical turning points, and deterministic fallbacks. |
| **Progressive Web App & Alerts** | Voice **"Ask the match"** (Web Speech API), **Offline PWA Scorecard** (`manifest.webmanifest` + Service Worker network-first cache), and real-time **Wicket Push Notifications**. |

---

## System Architecture & Visual Flowcharts

### High-Level Platform Architecture

```mermaid
flowchart LR
  User["Browser Client (React 19 + Vite PWA)"] -->|"HTTPS JSON (Bearer JWT in sessionStorage)"| ApiClient["frontend/src/services/apiClient.js"]
  User -->|"Single /ws Stream (useLiveSocket + WsTicket)"| WsServer["backend/src/websocket/wsServer.js"]

  ApiClient -->|"Helmet + CORS + Morgan + Rate Limiters"| ExpressApp["backend/src/app.js"]
  ExpressApp --> Routers["API Routers (/api/*)"]
  Routers --> Middleware["Zod Validation + authenticateUser + authorizeRoles"]
  Middleware --> Controllers["Thin Controllers"]

  Controllers --> CoreServices["Match, Scoring, Prediction, Leaderboard, Chat, Sportmonks & Simulator Services"]
  Controllers --> AIModule["AI Intelligence Module (backend/src/modules/ai)"]

  Sportmonks["Sportmonks Cricket API v2.0"] -.->|"Scheduled Sync Job"| CoreServices
  DemoJob["Always-Live Demo Simulator (2.5s)"] -.->|"Ball Loop"| CoreServices

  CoreServices -->|"Atomic MongoDB Sessions"| MongoDB[("MongoDB Atlas")]
  CoreServices -->|"Enqueue Post-Commit Events"| Outbox["OutboxEvent Collection"]
  Outbox -->|"Strict Per-Match & Per-Room Ordering"| Publisher["Outbox Publisher"]
  Publisher -->|"Local + Redis Pub/Sub Fan-Out"| WsServer

  CoreServices -.->|"Post-Commit Hook"| CommentaryJob["Async AI Commentary Queue"]
  CommentaryJob -->|"Grounded Telemetry"| AIModule
  AIModule -->|"Timeout + Retry Adapter"| Gemini["Google Gemini API (@google/genai)"]
  AIModule -->|"Fallback Templates"| Fallback["Deterministic Fallback Engine"]
```

---

### Atomic Scoring, Transactional Outbox & WebSocket Replay Flow

Every live delivery guarantees that **MongoDB remains the single source of truth**, `OutboxEvent` records commit atomically inside the same transaction, and reconnecting viewers recover missed balls in strict `seq` order without gaps or duplicates.

```mermaid
sequenceDiagram
  autonumber
  participant Scorer as "Admin / Simulator / Sportmonks"
  participant API as "Scoring Engine"
  participant DB as "MongoDB Transaction"
  participant Outbox as "Outbox Publisher"
  participant WS as "/ws Engine + Redis Pub/Sub"
  participant AI as "AI Commentary Job"
  participant Viewer as "Viewer Browser"

  Scorer->>API: "Submit delivery + Idempotency-Key"
  API->>DB: "Validate state, increment Match.nextSequenceNumber"
  DB->>DB: "Save Ball + Innings aggregates + ScoringAudit + OutboxEvent (PENDING)"
  DB-->>API: "Transaction Committed"
  API-->>Scorer: "201 Created (Authoritative Ball & Scorecard)"

  API->>Outbox: "notifyOutboxCommitted()"
  API--)AI: "scheduleBallCommentaryJob() (Non-blocking)"

  Outbox->>WS: "Publish BALL_RECORDED / ball (seq N)"
  WS-->>Viewer: "Broadcast envelope (< 1s across clients)"

  Note over Viewer,WS: "Viewer reconnects with since = N-3"
  Viewer->>WS: "Connect /ws?matchId=...&since=N-3 or SUBSCRIBE_MATCH"
  WS->>WS: "Register live buffer BEFORE replay query"
  WS-->>Viewer: "Replay balls N-2..N -> Drain Buffer -> Stream Live"

  AI->>DB: "Save AICommentary + OutboxEvent (AI_COMMENTARY_CREATED)"
  AI->>Outbox: "notifyOutboxCommitted()"
  Outbox->>WS: "Broadcast AI_COMMENTARY_CREATED"
```

---

### Smart Over Prediction Lifecycle & Undo Reconciliation

Predictions never trust browser countdown timers or client-supplied point totals. Every over round transitions atomically and reverses safely if a delivery is undone or corrected later.

```mermaid
flowchart TD
  Start(["Live Innings Advances"]) --> AutoOpen["Auto-create PredictionRound for Target Over (OPEN)"]
  AutoOpen --> Submit["Authenticated Fans Submit Bucket: 0-5 | 6-10 | 11+"]
  Submit --> LockCheck{"First Delivery of Target Over Bowled or locksAt Reached?"}
  LockCheck -- "No" --> Submit
  LockCheck -- "Yes" --> Locked["Transition Round to LOCKED (Reject Late Writes)"]
  Locked --> OverDone{"6 Legal Deliveries Completed?"}
  OverDone -- "Innings Ended Early" --> Cancelled["Mark Round CANCELLED & Void Predictions (Streak Unchanged)"]
  OverDone -- "Yes" --> Settle["Sum Actual Over Runs (Batter + Wides + No-Balls + Byes + Leg-Byes + Penalty)"]
  Settle --> Award["Award +10 (Exact) or +3 (Adjacent), Update Streaks, Accuracy & Cache, Emit Outbox Events"]
  Award --> Achievements["Evaluate 10 Achievement Badges Idempotently"]
  Achievements --> Correction{"Ball Undone or Corrected Later?"}
  Correction -- "Yes" --> Reverse["PredictionSettlement Audit: Reverse Prior Delta & Re-settle Cleanly"]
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
  AntiSpam -- "Pass" --> Layer1["Layer 1: Strip HTML, Block Phishing, PII, Profanity & Threats; Allow Cricket Banter"]
  Layer1 -- "BLOCK" --> AuditBlock["Log Audit + Reject (HTTP 422 on Match Chat / 400 Room API)"]
  Layer1 -- "ALLOW / FLAG" --> Layer2["Layer 2: Server-Side Gemini Classification (Timeout + Fallback)"]
  Layer2 -- "FLAG / REVIEW" --> ModQueue["Save FLAGGED + Emit CHAT_MESSAGE_FLAGGED to Moderators"]
  Layer2 -- "ALLOW" --> Persist["Save ACTIVE ChatMessage + Atomic Room Sequence + Outbox"]
  Persist --> FanOut["Broadcast CHAT_MESSAGE_CREATED to Room Subscribers"]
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
| **Frontend Core** | React `19.3.1`, Vite `8.4.5`, React Router DOM `7.18.8`, Tailwind CSS `3.4.19`, PWA Service Worker |
| **UI, Motion & Charts** | Lucide React `1.94.0`, Framer Motion `15.0.3`, Recharts `3.11.3`, Web Speech API, Notifications API |
| **Frontend Quality** | Vitest `5.1.2`, React Testing Library `16.3.3`, jsdom `29.1.1`, Oxlint `1.98.0` |
| **Backend Core** | Node.js (v20+, verified on `v22.13.0`), Express `4.21.2` (ES Modules) |
| **Database & Real-Time** | Mongoose `8.9.5` (MongoDB Atlas + transactions), native `ws` `8.18.0`, optional Redis Pub/Sub |
| **External Cricket & AI** | Sportmonks Cricket API v2.0, Google Gemini SDK `@google/genai` `3.12.0` (`gemini-3.5-flash-lite`) |
| **Security & Validation** | Zod `3.24.1`, `jsonwebtoken` `9.0.2`, `bcryptjs` `2.4.3`, Helmet `8.0.0`, CORS `2.8.5`, `express-rate-limit` `7.5.0`, Morgan `1.10.0` |
| **Backend Testing** | Vitest `3.0.4`, Supertest `7.0.0` |

---

## Complete Repository Structure

```text
Criket/
├── README.md                                  # Master system overview, flowcharts, setup & API reference
├── render.yaml                                # Render Blueprint for Krikbuzz Live backend Web Service
├── .gitignore                                 # Excludes .env, node_modules, dist & internal status/docs
├── frontend/
│   ├── vercel.json                            # Vercel SPA deep-link rewrites + asset caching headers
│   ├── .env.example                           # Vite API & WebSocket base URL template
│   ├── index.html                             # Daylight Studio Google Fonts & PWA manifest link
│   ├── package.json
│   ├── tailwind.config.js                     # Pastel Daylight Studio tokens
│   ├── vite.config.js                         # Vite chunks + Vitest jsdom isolation
│   ├── .oxlintrc.json                         # Oxlint rules
│   ├── public/                                # favicon.svg, manifest.webmanifest, sw.js (Offline PWA Scorecard)
│   └── src/
│       ├── App.jsx                            # Lazy routes (/match & /match/:matchId), ErrorBoundary, AuthProvider
│       ├── main.jsx                           # React root + Service Worker registration
│       ├── constants/routes.js
│       ├── context/                           # AuthContext.js, AuthProvider.jsx
│       ├── hooks/                             # useAuth, useAsyncData, useHomeData, useLiveSocket
│       ├── services/                          # apiClient, authService, matchService, communityService, newsService, mockData
│       ├── utils/notifications.js             # Browser Wicket Alert notifications
│       ├── components/
│       │   ├── common/                        # Badge, BallChip, Button, Card, TeamFlag, Loaders, ErrorBoundary
│       │   ├── fanzone/                       # FanChatMessageItem, FanPollsCard, FanModerationPanel
│       │   ├── home/                          # LandingHero, FeatureDirectory, HeroMatchSection, LiveMatchCards, etc.
│       │   ├── layout/                        # Navbar, collapsible Sidebar (top X button), full-screen AppLayout
│       │   └── match-centre/                  # ScoreboardHeader (Wicket Alerts), OverviewTab, ScorecardTab, CommentaryTab, AnalyticsTab, AiInsightsPanel
│       ├── pages/                             # HomePage, LiveMatchesPage, MatchCentrePage, PredictionsPage, LeaderboardPage, FanZonePage, AskAIPage (Voice mic), LoginPage, SignupPage, ProfilePage, NotFoundPage
│       └── test/                              # 11 Vitest + Testing Library integration suites (22 tests)
└── backend/
    ├── Dockerfile                             # Production Node 22 Alpine container with /api/health check
    ├── .dockerignore
    ├── .env.example                           # Environment template (server, MongoDB, JWT, WS, Gemini, Sportmonks & Redis)
    ├── package.json
    ├── README.md                              # Backend developer reference
    └── src/
        ├── app.js                             # Express middleware, CORS, Helmet, Morgan, X-Request-Id, rate limiters, routes
        ├── server.js                          # HTTP + WebSocket startup, AI job recovery, Sportmonks & Demo jobs, graceful shutdown
        ├── config/                            # env.js, database.js, gemini.js
        ├── constants/                         # appConstants.js, httpStatus.js
        ├── controllers/                       # auth, chat, health, innings, leaderboard, match, news, player, prediction, scoring, team, user
        ├── jobs/                              # aiCommentary.job.js, demoSimulator.job.js, sportmonksSync.job.js
        ├── middleware/                        # authMiddleware, errorHandler, rateLimiter, validateRequest
        ├── models/                            # User, Team, Player, Match, Innings, Ball, ScoringAudit, OutboxEvent, WsTicket, PredictionRound, Prediction, PredictionSettlement, Tournament, Achievement, UserAchievement, ChatRoom, ChatMessage, MessageReaction, MessageReport, ChatModerationLog, ChatPoll, PollVote, NewsArticle
        ├── modules/ai/                        # ai.routes, ai.controller, ai.service, ai.model, ai.validation, ai.constants, ai.context.builder, ai.commentary.service, ai.analysis.service, ai.conversation.service, ai.cache.service, ai.prompt.builder, ai.gemini.provider, ai.fallback.service
        ├── routes/                            # index, adminRoutes, authRoutes, chatRoutes, chatAdminRoutes, healthRoutes, leaderboardRoutes, matchRoutes, newsRoutes, playerRoutes, predictionRoutes, teamRoutes, tournamentRoutes, achievementRoutes, userRoutes
        ├── scripts/                           # seedAdmin.js, seedMatches.js
        ├── services/                          # scoringEngine, scoringService, matchService, inningsService, predictionService, predictionSettlementService, leaderboardService, achievementService, tournamentService, chatService, chatModerationService, chatSpamService, chatPollService, chatAdminService, authService, userService, wsTicketService, healthService, teamService, playerService, newsService, demoSimulatorService, sportmonksClient, sportmonksSyncService
        ├── utils/                             # ApiError, asyncHandler, jwt, matchResolver, objectId, outboxHelper, leaderboardCache, transaction
        ├── validators/                        # Zod schemas (auth, user, match, scoring, ws, prediction, leaderboard, chat)
        └── websocket/                         # wsServer.js, wsPubSubAdapter.js, outboxPublisher.js, eventEnvelope.js, wsMetrics.js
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
  - `Prediction Points`: **`+10`** exact bucket, **`+3`** adjacent bucket (`0-5` ↔ `6-10` ↔ `11+`), **`0`** far miss.
  - `Prediction Accuracy (%)` = `(correctPredictions / settledNonVoidPredictions) * 100`

### Leaderboard Ranking Tie-Breakers (`leaderboardService.js`)
Deterministic competition ranking (`1, 2, 2, 4`):
1. Higher **Total Prediction Points** (`points`)
2. Higher **Prediction Accuracy %** (`accuracyPercentage`)
3. Higher **Correct Predictions** (`correctPredictions`)
4. Earlier **Achievement Timestamp** (`lastPointsEarnedAt`)

---

## Frontend Experience (Daylight Studio + PWA)

- **Design Tokens**: Cool-mist porcelain background (`#F4F7FB`), elevated white cards (`#FFFFFF`), emerald primary (`#16A34A`), ocean blue (`#0284C7`), AI violet (`#7C3AED`), amber (`#D97706`), coral (`#E11D48`), italic `Instrument Serif` / `Playfair Display` accents, `Outfit` headings, `Plus Jakarta Sans` UI body, and `JetBrains Mono` (`tabular-nums`) scores.
- **Adaptive Workspace Layout**: Sticky top navbar, collapsible sidebar with top `X` close button, automatic full-screen workspace expansion when closed, and mobile bottom nav.
- **Single-Feature Pages**:
  - `/` (`HomePage`), `/live` (`LiveMatchesPage`), `/match` & `/match/:matchId` (`MatchCentrePage` with dynamic live match resolution, Overview, Scorecard, AI-enhanced Commentary, Analytics & Turning Points, and Wicket Alerts), `/predictions`, `/leaderboard`, `/fan-zone`, `/ask-ai` (with Voice Input), `/login`, `/signup`, and `/profile` (`ProtectedRoute`).
- **Offline PWA Support**: Installs via [manifest.webmanifest](frontend/public/manifest.webmanifest) and caches scorecards in [sw.js](frontend/public/sw.js) so previously viewed scorecards remain readable offline.

---

## API Reference (REST & WebSocket `/ws`)

### REST Endpoints

| Domain | Public Read / User Endpoints | Admin / Moderator / Scorer Endpoints |
| --- | --- | --- |
| **Health & Auth** | `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/ws-ticket` | `GET /api/auth/admin-check`, `GET /api/admin/diagnostics` *(ADMIN)* |
| **Profile, News & Cricket** | `GET/PATCH /api/users/me`, `GET /api/news`, `GET /api/teams`, `GET /api/teams/:teamId`, `GET /api/teams/:teamId/players`, `GET /api/players/:playerId`, `GET /api/matches`, `GET /api/matches/live`, `GET /api/matches/upcoming`, `GET /api/matches/:matchId`, `GET /api/matches/:matchId/balls?since=`, `GET /api/matches/:matchId/innings`, `GET /api/matches/:matchId/scorecard` | `POST/PATCH/DELETE /api/admin/teams`, `/api/admin/players`, `/api/admin/matches`, `POST /api/admin/matches/:matchId/innings`, `PATCH /api/admin/innings/:inningsId`, `POST /api/matches/:matchId/simulate`, `POST /api/admin/sync/sportmonks` *(ADMIN)* |
| **Scoring Engine** | `GET /api/matches/:matchId/innings/:inningsId/balls`, `/scorecard`, `/summary` | `POST /api/admin/matches/:matchId/innings/:inningsId/balls`, `POST .../undo-last-ball` *(ADMIN, SCORER)* |
| **Predictions** | `POST /api/matches/:matchId/predictions`, `GET /api/predictions/matches/:matchId/active`, `GET /api/predictions/rounds/:roundId`, `GET .../my-prediction`, `POST/PUT .../submit`, `GET /api/predictions/me/history`, `GET /api/predictions/me/stats` | `POST /api/admin/predictions/rounds`, `.../lock`, `.../settle`, `.../cancel` *(ADMIN)* |
| **Leaderboards & Badges** | `GET /api/matches/:matchId/leaderboard`, `GET /api/leaderboard/global`, `/weekly`, `/monthly`, `/tournament/:tournamentId`, `/match/:matchId`, `/users/:userId`, `/me`, `/me/achievements`, `/me/history`, `/me/ranks`, `GET /api/tournaments`, `GET /api/achievements` | `POST/PATCH /api/admin/tournaments`, `/api/admin/achievements` *(ADMIN)* |
| **Fan Zone Chat** | `POST /api/matches/:matchId/chat`, `GET /api/chat/rooms`, `/rooms/:roomId`, `/rooms/:roomId/messages?cursor=&limit=30`, `/rooms/:roomId/polls`, `GET /api/chat/me/status`, `POST /api/chat/rooms/:roomId/messages`, `PATCH/DELETE /api/chat/messages/:messageId`, `POST/DELETE .../reactions`, `POST .../report`, `POST /api/chat/polls/:pollId/vote` | `GET /api/admin/chat/reports`, `/flagged`, `/audit-logs`, `POST /rooms`, `POST /polls`, `POST /messages/:id/hide`, `/restore`, `DELETE /messages/:id`, `POST /reports/:id/dismiss`, `POST /users/:id/mute`, `/unmute`, `/suspend` *(ADMIN, MODERATOR)* |
| **AI Intelligence** | `POST /api/matches/:matchId/ask`, `GET /api/ai/health`, `GET /api/ai/matches/:matchId/commentary`, `/commentary/latest`, `POST .../commentary/generate`, `POST .../ask`, `GET/POST .../conversations`, `GET/DELETE /api/ai/conversations/:conversationId`, `GET/POST .../summary`, `GET .../analysis`, `GET .../insights`, `GET .../players/:playerId/analysis`, `GET .../teams/:teamId/analysis` | — |

### WebSocket `/ws` Envelope & Events
- Supports **both** query-param streaming (`/ws?matchId=<id>&since=<seq>` emitting `{ type: "ball", seq, ... }`) and structured `SUBSCRIBE_MATCH` / `JOIN_ROOM` client frames (`{ version: 1, type, eventId, matchId?, roomId?, sequenceNumber, timestamp, payload }`).
- **Client Messages**: `SUBSCRIBE_MATCH`, `UNSUBSCRIBE_MATCH`, `PING`, `JOIN_ROOM`, `LEAVE_ROOM`, `SEND_MESSAGE`, `EDIT_MESSAGE`, `DELETE_MESSAGE`, `ADD_REACTION`, `REMOVE_REACTION`, `TYPING_START`, `TYPING_STOP`, `SEND_POLL_VOTE`.
- **Server Events**: `MATCH_SNAPSHOT`, `SUBSCRIBED`, `UNSUBSCRIBED`, `REPLAY_STARTED`, `REPLAY_COMPLETED`, `ball`, `BALL_RECORDED`, `BALL_CORRECTED`, `BALL_UNDONE`, `SCORE_UPDATED`, `INNINGS_STARTED`, `INNINGS_COMPLETED`, `MATCH_STATUS_CHANGED`, `PREDICTION_*`, `LEADERBOARD_UPDATED`, `USER_RANK_CHANGED`, `ACHIEVEMENT_UNLOCKED`, `TOURNAMENT_LEADERBOARD_UPDATED`, `CHAT_*`, `AI_COMMENTARY_CREATED`, `AI_COMMENTARY_UPDATED`, `AI_COMMENTARY_FAILED`, `ERROR`, `PONG`.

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
GEMINI_MODEL=gemini-3.5-flash-lite
AI_ENABLED=true
AI_COMMENTARY_ENABLED=true
AI_ANALYSIS_ENABLED=true
AI_REQUEST_TIMEOUT_MS=15000
AI_MAX_OUTPUT_TOKENS=500
AI_CACHE_TTL_SECONDS=300
AI_MAX_QUESTIONS_PER_MINUTE=10
SPORTMONKS_API_TOKEN=
SPORTMONKS_BASE_URL=https://cricket.sportmonks.com/api/v2.0
SPORTMONKS_SYNC_ENABLED=false
SPORTMONKS_SYNC_INTERVAL_MS=60000
REDIS_URL=
```

### Frontend (`frontend/.env` copied from `frontend/.env.example`)

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_WS_URL=ws://localhost:5000/ws
```

> Never configure `GEMINI_API_KEY`, `SPORTMONKS_API_TOKEN`, `JWT_SECRET`, or `MONGODB_URI` in frontend environment variables or commit `.env` files to Git.

---

## Getting Started & Development Commands

### Prerequisites
- Node.js `v20+` (verified on `v22.13.0`)
- npm `v10+`
- MongoDB Atlas cluster (with replica-set transactions enabled)

### 1. Start the Backend

```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGODB_URI, JWT_SECRET, and optional GEMINI_API_KEY / SPORTMONKS_API_TOKEN / REDIS_URL in backend/.env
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
cp .env.example .env
npm run dev
```

Open `http://localhost:5173/` in your browser.

---

## Production Deployment (Vercel + Render + Docker)

### 1. Deploy Backend (`Render` / `Railway` / `Docker`)

- **Render Blueprint**: Connect the GitHub repository to Render — [`render.yaml`](render.yaml) configures the Node Web Service (`rootDir: backend`, `buildCommand: npm ci`, `startCommand: npm start`, `healthCheckPath: /api/health`).
- **Docker**:
  ```bash
  docker build -t krikbuzz-live-backend ./backend
  docker run -p 5000:5000 --env-file ./backend/.env krikbuzz-live-backend
  ```
- **Required Production Environment Variables**:
  - `NODE_ENV=production`
  - `PORT=5000`
  - `MONGODB_URI=<your-mongodb-atlas-srv-or-replica-set-uri>`
  - `JWT_SECRET=<64-char-random-secret>`
  - `CLIENT_URL=https://<your-vercel-domain>.vercel.app` (supports comma-separated origins)
  - `GEMINI_API_KEY=<your-gemini-api-key>`
  - `GEMINI_MODEL=gemini-3.5-flash-lite`
  - Optional: `REDIS_URL` (for multi-instance WS scaling), `SPORTMONKS_API_TOKEN` & `SPORTMONKS_SYNC_ENABLED=true`

### 2. Deploy Frontend (`Vercel`)

- Import the repository in Vercel with **Root Directory** set to `frontend` (Build command `npm run build`, Output directory `dist`).
- [`frontend/vercel.json`](frontend/vercel.json) handles SPA fallback rewrites so refreshing routes like `/predictions`, `/match/demo`, `/profile`, and `/ask-ai` resolves cleanly without 404 errors.
- **Required Vercel Environment Variables**:
  - `VITE_API_BASE_URL=https://<your-backend-domain>/api`
  - `VITE_WS_URL=wss://<your-backend-domain>/ws`

---

## Security, Grounding & Scalability Architecture

- **Zero Client Secrets**: Only the stateless JWT travels in `window.sessionStorage`; WebSocket authentication supports short-lived single-use SHA-256 hashed tickets minted via `POST /api/auth/ws-ticket` (long-lived JWTs in WS query parameters are rejected with `401`).
- **XSS & Prompt Injection Protection**: User chat messages and AI inputs strip raw HTML/control bytes and render as React text nodes (zero `dangerouslySetInnerHTML`); prompt-injection patterns are refused locally without reaching Gemini; AI score assertions contradicting DB state are rejected.
- **Read-Only AI Guarantee**: Gemini has zero write capability against scores, predictions, leaderboards, or moderation states, and `winProbabilityModelAvailable` remains `false` until a calibrated statistical model exists.
- **Horizontal Scaling**: Optional `REDIS_URL` switches `wsPubSubAdapter.js` onto Redis Pub/Sub so multiple backend WebSocket nodes fan out live balls seamlessly alongside sequence-ordered outbox replay.

---

## Verification Results (Tests, Linter & Build)

| Check | Command | Verified Result |
| --- | --- | --- |
| **Backend Automated Suite** | `cd backend && npm test` | **Passed** — `13/13` test files, **65/65 tests passed** (`auth`, `healthAndApp`, `databaseAndServer`, `matchesAndAdmin`, `scoringEngine`, `scoringApi`, `websocketEngine`, `predictions`, `leaderboard`, `fanZone`, `aiIntelligence`, `sportmonksSync`, `e2eWorkflows` including 50-client WS fan-out `<1s`) |
| **Frontend Automated Suite** | `cd frontend && npm test` | **Passed** — `11/11` test files, **22/22 tests passed** (`authFlow`, `authValidation`, `useAsyncData`, `useLiveSocket`, `matchServiceAdapter`, `matchCentre`, `predictions`, `leaderboard`, `fanZone`, `aiIntelligence`, `e2eRoutes`) |
| **Frontend Static Linter** | `cd frontend && npm run lint` | **Passed** — `oxlint` `0` warnings, `0` errors across `77` files |
| **Frontend Production Build** | `cd frontend && npm run build` | **Passed** — `vite build` bundled `dist/` cleanly with code-split chunks + PWA `sw.js` & `manifest.webmanifest` |
| **Live Atlas & Sportmonks Check** | `npm run seed:matches` + live sync | **Passed** — Verified live MongoDB Atlas (`krikbuzz_live`), Sportmonks live fixture ingestion, and non-sensitive `/api/health` |
