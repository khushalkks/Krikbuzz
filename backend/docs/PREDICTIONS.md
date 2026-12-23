# Krikbuzz Live — Smart Cricket Prediction Engine (Phase 6)

## 1. Prediction Rules & Bucket Definitions

Users forecast the **total team runs scored in an upcoming over** (1-based `overNumber`, mapping to `Ball.overNumber = overNumber - 1`):

| Bucket ID | Label | Run Range |
| --- | --- | --- |
| `0_5` | `0–5 Runs` | `0 <= runs <= 5` |
| `6_10` | `6–10 Runs` | `6 <= runs <= 10` |
| `11_PLUS` | `11+ Runs` | `runs >= 11` |

### Authoritative Over Run Calculation
Actual runs are computed exclusively from persisted non-undone `Ball` documents (`backend/src/services/predictionSettlementService.js`):
- Includes **batter runs**, **wides**, **no-ball extras**, **byes**, **leg-byes**, and **penalty runs**.
- An over completes only when **6 legal deliveries** (`isLegalDelivery: true`) exist for `overNumber - 1` (`WIDE`, `NO_BALL`, and `PENALTY` do not advance legal ball count).

---

## 2. Points & Streak System

Centralized in `PREDICTION_SCORING_CONFIG` (`backend/src/constants/appConstants.js`):
- **Correct prediction (`WON`):** `+10` points
- **Incorrect prediction (`LOST`):** `0` points
- **Cancelled round (`VOID`):** `0` points

### Streak & Accuracy Rules
- `currentPredictionStreak` (synced onto `User.predictionStreak`): increments by `+1` on `WON`, resets to `0` on `LOST`, unchanged on `VOID` / `CANCELLED`.
- `longestPredictionStreak`: tracks the highest streak achieved.
- `accuracyPercentage`: `(correctPredictions / settledNonVoidPredictions) * 100` (returns `0` when zero non-void settled predictions exist).

---

## 3. Round Lifecycle & Automatic Generation

```text
OPEN ──(first ball of over OR locksAt reached OR admin lock)──> LOCKED ──(6 legal balls)──> SETTLED
  └──────────────────────────(innings ends early / match ends)─────────────────────────────> CANCELLED
```

- **Automatic Generation**:
  - Starting an innings (`IN_PROGRESS`) automatically creates Over `1`.
  - Recording deliveries locks the current over's `OPEN` round immediately and idempotently creates the next over's round (`overIndex + 2`) respecting `FORMAT_MAX_OVERS` (`T20: 20`, `ODI: 50`, `TEST: unlimited`), duplicate round prevention (`{ match, innings, overNumber }` unique index), and match/innings `LIVE`/`IN_PROGRESS` status.
- **Early Innings End / Match Abandonment**:
  - When an innings ends (`COMPLETED`, `DECLARED`, or `10` wickets all out) or a match transitions to `COMPLETED` / `ABANDONED`, incomplete `OPEN`/`LOCKED` rounds are cancelled (`CANCELLED`), predictions become `VOID`, and user streaks remain untouched.

---

## 4. Settlement, Corrections & Undo Recovery

- `PredictionSettlementService` runs atomically inside MongoDB transactions (`runInTransaction`) with idempotent guards (`settlementVersion` + identical runs/bucket check).
- **Ball Correction or Undo (`reconcilePredictionAfterBallChange`)**:
  - If an over stays complete (6 legal balls) and its bucket changes: previous awards (`pointsReversed`) are subtracted, new bucket awards (`pointsAwarded`) are applied, user streaks/accuracy are recomputed chronologically from persisted non-void settled predictions, and an immutable `PredictionSettlement` audit entry is saved.
  - If an over stays in the same bucket: `actualRuns` and audit are updated with `pointsReversed = 0, pointsAwarded = 0` (never re-awards).
  - If undoing a ball drops legal balls `< 6`: settled predictions revert cleanly to `ACTIVE`, points are reversed, user streaks/accuracy recompute, and the round returns to `LOCKED` (`>0` balls) or `OPEN` (`0` balls).

---

## 5. API Endpoints

### Public / Authenticated User Endpoints (`/api/predictions`)
- `GET /api/predictions/matches/:matchId/active` — List active/recent rounds with server timestamp (`serverTime`) and anonymized `bucketCounts`.
- `GET /api/predictions/rounds/:roundId` — Get round details and aggregated counts.
- `GET /api/predictions/rounds/:roundId/my-prediction` *(JWT)* — Get caller's prediction for the round.
- `POST /api/predictions/rounds/:roundId/submit` *(JWT)* — Submit prediction once before lock (`{ selectedBucket }`). Rejects duplicates (`409`) and post-lock submissions (`409`).
- `PUT /api/predictions/rounds/:roundId/submit` *(JWT)* — Edit existing prediction before lock.
- `GET /api/predictions/me/history` *(JWT)* — Paginated prediction history (`page`, `limit`).
- `GET /api/predictions/me/stats` *(JWT)* — Caller points, accuracy, correct/total predictions, current and longest streaks.

### Admin Endpoints (`/api/admin/predictions`, `ADMIN` role required)
- `POST /api/admin/predictions/rounds`
- `POST /api/admin/predictions/rounds/:roundId/lock`
- `POST /api/admin/predictions/rounds/:roundId/settle` *(executes `PredictionSettlementService`; enforces 6-legal-ball completion)*
- `POST /api/admin/predictions/rounds/:roundId/cancel`

---

## 6. WebSocket Events (Phase 5 Outbox Integration)

All prediction events enqueue onto `OutboxEvent` inside the database transaction and broadcast strictly AFTER commit:
- `PREDICTION_ROUND_CREATED`
- `PREDICTION_ROUND_UPDATED`
- `PREDICTION_ROUND_LOCKED`
- `PREDICTION_SUBMITTED` *(anonymized aggregate counts only — no private user picks/PII exposed)*
- `PREDICTION_SETTLED`
- `PREDICTION_CANCELLED`
- `PREDICTION_STATS_UPDATED`

---

## 7. Security Rules & Environment Configuration

- Server-authoritative locking checks BOTH `now >= round.locksAt` AND existing `Ball` deliveries in the target over; client clocks cannot bypass locks.
- Dedicated `predictionRateLimiter` protects `/api/predictions/*`.
- Unique indexes enforce `{ match, innings, overNumber }` on `PredictionRound`, `{ user, round }` on `Prediction`, and `{ round, settlementVersion }` on `PredictionSettlement`.
- Uses existing `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `WS_PATH` (backend) and `VITE_API_BASE_URL`, `VITE_WS_URL` (frontend).

---

## 8. Local Testing

```powershell
# Backend Phase 6 + regression tests
cd backend; npm test

# Frontend tests, oxlint, and production build
cd frontend; npm test; npm run lint; npm run build
```
