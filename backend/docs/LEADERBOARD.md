# Krikbuzz Live — Global Leaderboard, Ranking & Achievement Engine (Phase 7)

## 1. Leaderboard Categories

| Category | Source Data | Reset / Scoping Rule |
| --- | --- | --- |
| **Global** | `User` cumulative prediction stats (`points`, `correctPredictions`, `settledPredictions`, `lastPointsEarnedAt`) | All-time standings, top 100 default, paginated |
| **Weekly** | Finalized non-void `Prediction` docs (`status IN ['WON', 'LOST']`) | Current UTC calendar week (`Monday 00:00:00Z` -> next `Monday 00:00:00Z`), supports `weekOffset` history without deleting lifetime points |
| **Monthly** | Finalized non-void `Prediction` docs (`status IN ['WON', 'LOST']`) | Current UTC calendar month (`1st 00:00:00Z` -> next month `1st 00:00:00Z`), supports `monthOffset` history |
| **Tournament** | Finalized non-void `Prediction` docs across matches referencing `Match.tournament = tournamentId` | Isolated per `Tournament`; matches without a tournament are excluded |
| **Match-Wise** | Finalized non-void `Prediction` docs where `match = matchId` | Isolated per individual match |

---

## 2. Deterministic Ranking & Tie-Handling Rules

Implemented in `backend/src/services/leaderboardService.js` (`assignCompetitionRanks`):
1. Higher **prediction points** (`points` desc)
2. Higher **accuracy percentage** (`(correctPredictions / settledNonVoidPredictions) * 100` desc; `0` when zero settled)
3. Higher **correct predictions** (`correctPredictions` desc)
4. Earlier **points achievement timestamp** (`lastPointsEarnedAt` / `lastWonAt` asc)

Users with identical ranking metrics receive identical **standard competition rank** (`1, 2, 2, 4`). Only finalized `WON`/`LOST` predictions affect points and accuracy denominators; `ACTIVE` and `VOID` entries are excluded.

---

## 3. Achievement Catalogue & Unlock Policy

Centralized in `INITIAL_ACHIEVEMENTS` (`backend/src/constants/appConstants.js`) and evaluated inside `backend/src/services/achievementService.js`:

1. `FIRST_PREDICTION` — 1+ settled predictions (`COMMON`)
2. `FIRST_WIN` — 1+ correct predictions (`COMMON`)
3. `PREDICTION_MASTER` — 50+ correct predictions (`EPIC`)
4. `ACCURACY_EXPERT` — `>= 20` settled predictions AND `>= 80%` accuracy (`EPIC`)
5. `HOT_STREAK` — `>= 5` consecutive correct predictions (`RARE`)
6. `UNSTOPPABLE` — `>= 10` consecutive correct predictions (`LEGENDARY`)
7. `CENTURY_PREDICTOR` — `>= 100` settled predictions (`RARE`)
8. `TOP_10_PLAYER` — Global rank `<= 10` (`EPIC`)
9. `PODIUM_FINISHER` — Global rank `<= 3` (`LEGENDARY`)
10. `TOURNAMENT_CHAMPION` — Rank `1` on a `COMPLETED` tournament leaderboard (`LEGENDARY`)

### Persistence Policy for Achievements & Rank Fluctuations
- Achievements are stored permanently in `UserAchievement` with a unique `{ user, achievement }` compound index so each badge unlocks **at most once**.
- Rank-based achievements (`TOP_10_PLAYER`, `PODIUM_FINISHER`, `TOURNAMENT_CHAMPION`) act as **permanent historical milestone accomplishments**: once earned, temporary rank fluctuations later do not repeatedly revoke and re-unlock the badge.

---

## 4. Database Indexes & Aggregation Performance

- `User`: `{ points: -1, correctPredictions: -1, lastPointsEarnedAt: 1 }`
- `Prediction`: `{ user: 1, round: 1 }` (unique), `{ match: 1, status: 1, settledAt: -1 }`, `{ status: 1, settledAt: -1 }`, `{ submittedAt: -1 }`
- `PredictionRound`: `{ match: 1, innings: 1, overNumber: 1 }` (unique), `{ status: 1, settledAt: -1 }`
- `Tournament`: `{ status: 1, startDate: 1 }`, `{ startDate: 1, endDate: 1 }`
- `UserAchievement`: `{ user: 1, achievement: 1 }` (unique)
- Public leaderboards run via MongoDB `User.aggregate` / `Prediction.aggregate` pipelines with safe field projections (no `email`, `password`, `role`, or JWTs) and single-batch user hydration.

---

## 5. Caching Strategy & Limitations

- Implemented via `createLeaderboardCache` (`backend/src/utils/leaderboardCache.js`, default TTL `15000ms`).
- `invalidateLeaderboardsAfterSettlement` invalidates global, weekly, monthly, match, and tournament cache entries immediately after every committed settlement, undo/correction reconciliation, or tournament update.
- **Single-Instance Limitation:** This in-memory cache guarantees consistency on a single Node.js instance; multi-instance horizontal scaling requires backing this cache abstraction with a shared Redis store.

---

## 6. WebSocket Real-Time Events

Committed inside `OutboxEvent` alongside settlement/tournament writes and broadcast only AFTER database commit:
- `LEADERBOARD_UPDATED`
- `USER_RANK_CHANGED`
- `ACHIEVEMENT_UNLOCKED`
- `TOURNAMENT_LEADERBOARD_UPDATED`

Payloads contain public leaderboard identifiers/deltas only—no emails, passwords, or private account data.

---

## 7. API Endpoints

### Public Leaderboards (`/api/leaderboard`, optional Bearer token populates `myEntry`)
- `GET /api/leaderboard/global?page=1&limit=100`
- `GET /api/leaderboard/weekly?page=1&limit=100&weekOffset=0`
- `GET /api/leaderboard/monthly?page=1&limit=100&monthOffset=0`
- `GET /api/leaderboard/tournament/:tournamentId?page=1&limit=100`
- `GET /api/leaderboard/match/:matchId?page=1&limit=100`
- `GET /api/leaderboard/users/:userId`
- `GET /api/tournaments` & `GET /api/tournaments/:tournamentId`
- `GET /api/achievements`

### Authenticated Endpoints (`Bearer JWT`)
- `GET /api/leaderboard/me`
- `GET /api/leaderboard/me/achievements`
- `GET /api/leaderboard/me/history`
- `GET /api/leaderboard/me/ranks`

### Admin Endpoints (`ADMIN` role strictly enforced)
- `POST /api/admin/tournaments` & `PATCH /api/admin/tournaments/:tournamentId`
- `POST /api/admin/achievements` & `PATCH /api/admin/achievements/:achievementId`

---

## 8. Local Verification

```powershell
# Run full backend suite (including 24-case leaderboard & achievement tests)
cd backend; npm test

# Run frontend tests, oxlint, and production build
cd frontend; npm test; npm run lint; npm run build
```
