# Krikbuzz Live — Backend

Node.js + Express + Mongoose + WebSocket backend for **Krikbuzz Live**.

---

## Architecture

The backend follows a layered ES-module architecture with thin controllers, Zod validation, transactions where multi-document updates occur, and isolated business services:

```text
backend/
├── .env.example
├── package.json
├── README.md
├── src/
│   ├── app.js                         # Express middleware, CORS, Helmet, Morgan, rate limit, routes, error handlers
│   ├── server.js                      # HTTP server startup, DB connection, graceful shutdown (SIGINT/SIGTERM)
│   ├── config/
│   │   ├── env.js                     # Zod-validated environment configuration
│   │   └── database.js                # Mongoose MongoDB Atlas connection & status helpers
│   ├── constants/
│   │   ├── appConstants.js            # Roles, formats, statuses, transitions, rate-limit configs
│   │   └── httpStatus.js              # HTTP status code constants
│   ├── controllers/
│   │   ├── authController.js          # Register, login, getMe, logout, adminStatusCheck
│   │   ├── healthController.js        # /api/health
│   │   ├── inningsController.js       # Public innings & Admin innings management
│   │   ├── matchController.js         # Public match queries & Admin match CRUD
│   │   ├── playerController.js        # Public player detail & Admin player CRUD
│   │   ├── teamController.js          # Public teams/squads & Admin team CRUD
│   │   └── userController.js          # Authenticated GET/PATCH /api/users/me
│   ├── middleware/
│   │   ├── authMiddleware.js          # authenticateUser (JWT) & authorizeRoles (RBAC)
│   │   ├── errorHandler.js            # 404 & centralized error handler (Zod, Mongoose, ApiError)
│   │   ├── rateLimiter.js             # apiRateLimiter & authRateLimiter
│   │   └── validateRequest.js         # Zod body & query validation middleware
│   ├── models/
│   │   ├── User.js                    # User schema with bcrypt hashing & toSafeUser()
│   │   ├── Team.js                    # Team schema (unique name, unique shortName)
│   │   ├── Player.js                  # Player schema (Team ref, unique fullName per team)
│   │   ├── Match.js                   # Match schema (status/format/startTime indexes, teamA != teamB)
│   │   └── Innings.js                 # Innings schema (unique match+inningsNumber, legalBalls, overs/RR)
│   ├── routes/
│   │   ├── index.js                   # Mounts /health, /auth, /users, /teams, /players, /matches, /admin
│   │   ├── adminRoutes.js             # All /api/admin/* endpoints (authenticateUser + ADMIN role)
│   │   ├── authRoutes.js              # /api/auth/*
│   │   ├── healthRoutes.js            # /api/health
│   │   ├── matchRoutes.js             # /api/matches/*
│   │   ├── playerRoutes.js            # /api/players/*
│   │   ├── teamRoutes.js              # /api/teams/*
│   │   └── userRoutes.js              # /api/users/*
│   ├── scripts/
│   │   ├── seedAdmin.js               # Controlled initial ADMIN provisioning
│   │   └── seedMatches.js             # Idempotent development demo teams, players, matches & innings
│   ├── services/                      # Business logic & Mongoose transactions
│   ├── utils/                         # ApiError, asyncHandler, jwt, objectId, transaction
│   ├── validators/                    # Zod schemas (authValidators, matchValidators, userValidators)
│   └── websocket/                     # Reserved for Phase 4 native ws server
└── tests/
    ├── auth.test.js                   # 12 auth & RBAC tests
    ├── databaseAndServer.test.js      # DB error handling & server lifecycle tests
    ├── healthAndApp.test.js           # /api/health, 404 & global error tests
    └── matchesAndAdmin.test.js        # 7 integration suites (17 test cases) for Phase 3 & /users/me
```

---

## Database Schemas

### `User`
`name`, `username` (unique sparse), `email` (unique lowercase indexed), `password` (`select: false`, bcrypt hashed), `role` (`USER` | `ADMIN`, default `USER`), `avatar`, `favoriteTeam`, `points` (default `0`), `predictionStreak` (default `0`), timestamps.

### `Team`
`name` (unique), `shortName` (unique uppercase, 2–6 chars), `country`, `logo`, `primaryColor`, `homeGround`, timestamps.

### `Player`
`fullName`, `shortName`, `team` (ObjectId -> `Team`, indexed), `role` (`BATTER` | `BOWLER` | `ALL_ROUNDER` | `WICKET_KEEPER`), `battingStyle`, `bowlingStyle`, `nationality`, `image`, timestamps. Compound unique index `{ team: 1, fullName: 1 }` prevents duplicate players within the same team.

### `Match`
`title`, `shortTitle`, `format` (`T20` | `ODI` | `TEST`, indexed), `teamA` (ObjectId -> `Team`), `teamB` (ObjectId -> `Team`), `venue`, `city`, `country`, `startTime` (Date, indexed), `status` (`UPCOMING` | `LIVE` | `COMPLETED` | `ABANDONED`, indexed), `tossWinner`, `tossDecision` (`BAT` | `BOWL`), `winner`, `resultDescription`, `currentInnings`, `nextSequenceNumber` (monotonic atomic match sequence counter), `isDemo` (Boolean), timestamps. Pre-validate enforces `teamA !== teamB` and validates `tossWinner`/`winner` belong to the match.

### `Innings`
`match` (ObjectId -> `Match`, indexed), `inningsNumber` (1–4), `battingTeam` (ObjectId -> `Team`), `bowlingTeam` (ObjectId -> `Team`), `totalRuns`, `wickets` (0–10), `legalBalls`, `extras`, `extrasBreakdown` (`wides`, `noBalls`, `byes`, `legByes`, `penalty`), `currentStriker`, `currentNonStriker`, `currentBowler`, `partnershipRuns`, `partnershipBalls`, `fallOfWickets`, `lastSequenceNumber`, `inningsStatus` (`NOT_STARTED` | `IN_PROGRESS` | `COMPLETED` | `DECLARED`), timestamps. Unique compound index `{ match: 1, inningsNumber: 1 }`.

### `Ball`
`match` (ObjectId -> `Match`), `innings` (ObjectId -> `Innings`), `sequenceNumber` (monotonic per match), `inningsBallNumber`, `overNumber` (0-indexed), `deliveryNumber` (1–6), `striker`, `nonStriker`, `bowler`, `batterRuns`, `extras`, `totalRuns`, `extraType` (`NONE` | `WIDE` | `NO_BALL` | `BYE` | `LEG_BYE` | `PENALTY`), `isLegalDelivery`, `isWicket`, `wicketType` (`BOWLED` | `CAUGHT` | `LBW` | `RUN_OUT` | `STUMPED` | `HIT_WICKET` | `RETIRED_HURT` | `RETIRED_OUT`), `dismissedPlayer`, `fielder`, `commentary`, `nextStriker`, `nextNonStriker`, `idempotencyKey`, `isUndone`, `undoneAt`, `undoneBy`, `undoReason`, `createdBy`, timestamps. Enforces unique `{ match: 1, sequenceNumber: 1 }` and unique partial `{ match: 1, idempotencyKey: 1 }`.

### `ScoringAudit`
`match`, `innings`, `ball`, `sequenceNumber`, `actionType` (`BALL_RECORDED` | `BALL_UNDONE` | `BALL_CORRECTED`), `previousState`, `newState`, `performedBy`, `reason`, `timestamp`.

---

## Cricket Scoring Rules, Sequence Allocation & Undo Strategy

- **Legal Deliveries & Run Accounting**: `NONE`, `BYE`, and `LEG_BYE` count as legal balls (`legalBalls += 1`); `WIDE`, `NO_BALL`, and `PENALTY` do not advance `legalBalls`. Bowlers are charged `batterRuns` plus `WIDE`/`NO_BALL` extras (`BYE`, `LEG_BYE`, and `PENALTY` do not charge the bowler). Batters face balls on all deliveries except `WIDE` and `PENALTY`.
- **Wickets & Strike Rotation**: `BOWLED`, `CAUGHT`, `LBW`, `STUMPED`, and `HIT_WICKET` credit the bowler and count as team wickets; `RUN_OUT` and `RETIRED_OUT` count as team wickets without crediting the bowler; `RETIRED_HURT` retires the batter without incrementing team wickets or bowler wickets. Strike rotates on odd running runs and again upon completing the 6th legal delivery of an over.
- **Formulas**:
  - `Overs = floor(legalBalls / 6) + (legalBalls % 6) / 10`
  - `CRR = (totalRuns / legalBalls) * 6` (returns `'0.00'` when `legalBalls === 0`)
  - `Strike Rate = (batterRuns / ballsFaced) * 100` (returns `0` when `ballsFaced === 0`)
  - `Economy = (bowlerConcededRuns / legalBallsBowled) * 6` (returns `0` when `legalBallsBowled === 0`)
- **Sequence & Idempotency**: Each scoring write allocates the next sequence atomically via `Match.findOneAndUpdate({ _id }, { $inc: { nextSequenceNumber: 1 } })` inside a MongoDB session transaction (`runInTransaction`). Repeating a request with the same `Idempotency-Key` header returns `200 OK` (`deduplicated: true`) without creating duplicate balls.
- **Non-Destructive Undo**: `POST /api/admin/matches/:matchId/innings/:inningsId/undo-last-ball` marks the latest active `Ball` document `isUndone: true`, allocates a new monotonic sequence for the `BALL_UNDONE` `ScoringAudit` entry (never reusing undone sequence numbers or physically deleting balls), and recomputes `Innings` aggregates inside the transaction. Undo is blocked (`409 Conflict`) if a later non-undone event exists in the match.

---

## Environment Setup & Seed Commands

```bash
cd backend
npm install
cp .env.example .env
```

Environment variables (`backend/.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `5000` | HTTP server port |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `MONGODB_URI` | `""` | MongoDB Atlas connection string (`mongodb+srv://...`) |
| `JWT_SECRET` | `""` | Secret key for signing/verifying JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | JWT expiry duration |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin |
| `GEMINI_API_KEY` | `""` | Gemini API key (Phase 4+) |

### Controlled Seed Commands

```bash
# Provision initial ADMIN account (requires ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD in env)
npm run seed:admin

# Idempotently seed development demo teams, players, matches & innings (refuses NODE_ENV=production)
npm run seed:matches
```

---

## API Reference

### Health & Authentication
- `GET /api/health` — Application & database health status.
- `POST /api/auth/register` — Register `USER` account (`201`).
- `POST /api/auth/login` — Authenticate & issue JWT (`200`).
- `GET /api/auth/me` — Get current authenticated user (`Bearer JWT`).
- `POST /api/auth/logout` — Stateless logout contract.
- `GET /api/auth/admin-check` — Verify `ADMIN` access.

### Authenticated User Profile (`/api/users`)
- `GET /api/users/me` — Fetch authenticated user profile (`Bearer JWT`).
- `PATCH /api/users/me` — Update only permitted fields (`name`, `username`, `avatar`, `favoriteTeam`). Rejects attempts to modify `role`, `points`, or `predictionStreak`.

### Public Cricket Endpoints
- `GET /api/teams` — List all teams.
- `GET /api/teams/:teamId` — Get team details.
- `GET /api/teams/:teamId/players` — Get team roster.
- `GET /api/players/:playerId` — Get player profile with populated team.
- `GET /api/matches` — List matches with query filters (`status`, `format`, `team`, `date` YYYY-MM-DD, `page`, `limit`, `sort`) and pagination metadata.
- `GET /api/matches/live` — List `LIVE` matches with persisted innings summaries.
- `GET /api/matches/upcoming` — List `UPCOMING` matches with team details.
- `GET /api/matches/:matchId` — Get match detail & innings summaries.
- `GET /api/matches/:matchId/innings` — List persisted innings for a match.
- `GET /api/matches/:matchId/scorecard` — Return match & persisted innings summaries only (no fabricated ball-by-ball commentary).

#### Example `GET /api/matches?status=LIVE&format=T20&page=1&limit=10`
```json
{
  "success": true,
  "matches": [
    {
      "_id": "665...",
      "title": "[Demo] India vs Australia — 3rd T20I",
      "shortTitle": "IND vs AUS 3rd T20I (Demo)",
      "format": "T20",
      "status": "LIVE",
      "isDemo": true,
      "venue": "Melbourne Cricket Ground",
      "inningsSummary": [
        {
          "inningsNumber": 1,
          "totalRuns": 198,
          "wickets": 6,
          "legalBalls": 120,
          "overs": "20.0",
          "runRate": "9.90",
          "inningsStatus": "COMPLETED"
        }
      ]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

### Admin Endpoints (`authenticateUser` + `authorizeRoles('ADMIN')`)
All `/api/admin/*` routes strictly reject unauthenticated (`401`) and non-`ADMIN` (`403`) requests:
- `POST /api/admin/teams` / `PATCH /api/admin/teams/:teamId` / `DELETE /api/admin/teams/:teamId` *(blocks deletion with `409` if referenced by matches, innings, or players)*
- `POST /api/admin/players` / `PATCH /api/admin/players/:playerId` / `DELETE /api/admin/players/:playerId` *(blocks deletion with `409` if team has active `LIVE`/`UPCOMING` matches)*
- `POST /api/admin/matches` / `PATCH /api/admin/matches/:matchId` / `DELETE /api/admin/matches/:matchId` *(deletes match + child innings in a transaction)*
- `POST /api/admin/matches/:matchId/innings` / `PATCH /api/admin/innings/:inningsId` *(validates team membership, enforces unique `(match, inningsNumber)`, updates `Match.currentInnings` in a transaction)*

#### Example `POST /api/admin/matches/:matchId/innings`
Request:
```json
{
  "inningsNumber": 1,
  "battingTeam": "665000000000000000000001",
  "bowlingTeam": "665000000000000000000002",
  "totalRuns": 176,
  "wickets": 4,
  "legalBalls": 104,
  "extras": 7,
  "inningsStatus": "IN_PROGRESS"
}
```
Response (`201 Created`):
```json
{
  "success": true,
  "message": "Innings created successfully",
  "innings": {
    "_id": "665...",
    "inningsNumber": 1,
    "totalRuns": 176,
    "wickets": 4,
    "legalBalls": 104,
    "overs": "17.2",
    "runRate": "10.15",
    "inningsStatus": "IN_PROGRESS"
  }
}
```

### Phase 4 Ball-by-Ball Scoring & Scorecard Endpoints
- `GET /api/matches/:matchId/innings/:inningsId/balls` — Paginated ball-by-ball history (`page`, `limit`, `order`, `includeUndone`).
- `GET /api/matches/:matchId/innings/:inningsId/scorecard` — Authoritative persisted scorecard (`totalRuns`, `wickets`, `overs`, `legalBalls`, `runRate`, `extrasBreakdown`, `batterStats`, `bowlingStats`, `fallOfWickets`, `partnership`, `currentCrease`, `overProgression`).
- `GET /api/matches/:matchId/innings/:inningsId/summary` — Latest persisted innings summary.
- `POST /api/admin/matches/:matchId/innings/:inningsId/balls` *(`ADMIN` or `SCORER`, optional `Idempotency-Key` header)* — Submit one delivery atomically inside a transaction.
- `POST /api/admin/matches/:matchId/innings/:inningsId/undo-last-ball` *(`ADMIN` or `SCORER`)* — Non-destructive undo of the latest active delivery with audit entry.

#### Example `POST /api/admin/matches/:matchId/innings/:inningsId/balls`
Request (`Idempotency-Key: ov-1-ball-4`):
```json
{
  "striker": "665000000000000000000101",
  "nonStriker": "665000000000000000000102",
  "bowler": "665000000000000000000201",
  "batterRuns": 4,
  "extraType": "NONE",
  "isWicket": false
}
```
Response (`201 Created`):
```json
{
  "success": true,
  "deduplicated": false,
  "ball": {
    "sequenceNumber": 4,
    "overNumber": 0,
    "deliveryNumber": 4,
    "batterRuns": 4,
    "extras": 0,
    "totalRuns": 4,
    "isLegalDelivery": true
  },
  "scorecard": {
    "totalRuns": 18,
    "wickets": 0,
    "legalBalls": 4,
    "overs": "0.4",
    "runRate": "27.00"
  }
}
```

### Phase 5 Real-Time WebSocket Engine (`/ws`)
See [docs/WEBSOCKET.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/docs/WEBSOCKET.md) for the complete Phase 5 architecture, single-use `POST /api/auth/ws-ticket` authentication, `OutboxEvent` publisher contract, replay/snapshot gap recovery, environment configuration (`WS_PATH`), and multi-browser verification steps.

### Phase 6 Smart Cricket Prediction Engine (`/api/predictions`)
See [docs/PREDICTIONS.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/docs/PREDICTIONS.md) for next-over prediction buckets, server-authoritative locking, automatic over round generation, idempotent settlement, streak/accuracy calculations, undo/correction reconciliation, and WebSocket event contracts.

### Phase 7 Leaderboard, Tournament & Achievement System (`/api/leaderboard`)
See [docs/LEADERBOARD.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/docs/LEADERBOARD.md) for Global, Weekly (UTC), Monthly (UTC), Tournament, and Match-wise ranking rules, competition tie-breaking, achievement milestones, TTL caching/invalidation, and WebSocket events.

### Phase 8 Fan Zone, Real-Time Live Chat & AI Moderation (`/api/chat`)
See [docs/FAN_ZONE.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/docs/FAN_ZONE.md) for `MATCH_ROOM` / `TOURNAMENT_ROOM` / `GENERAL_FAN_ZONE` architecture, cursor pagination, replies & mentions, reactions, layered deterministic + Gemini AI moderation, sliding-window anti-spam limits, live polls, moderator RBAC actions (`/api/admin/chat/*`), and WebSocket room events.

### Phase 9 AI Cricket Intelligence Engine (`/api/ai`)
See [docs/AI_CRICKET_INTELLIGENCE.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/docs/AI_CRICKET_INTELLIGENCE.md) for `@google/genai` integration, `MatchContextBuilder`, prioritized asynchronous commentary + restart recovery, Ask the Match grounded conversations & prompt-injection defense, match summaries, player/team analysis, turning-point detection, caching/rate-limiting, and deterministic fallback behavior.

---

## Development Commands

```bash
npm run dev          # Start development server with nodemon
npm start            # Start production server
npm test             # Run Vitest + Supertest suite
npm run seed:admin   # Provision initial ADMIN account
npm run seed:matches # Seed idempotent demo teams, players, matches & innings
```
