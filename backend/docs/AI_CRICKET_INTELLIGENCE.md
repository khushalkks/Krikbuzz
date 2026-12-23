# Phase 9 — AI Cricket Intelligence Engine (Gemini API)

Complete reference for Krikbuzz Live's backend-grounded Gemini AI engine, Match Context Builder, asynchronous ball commentary pipeline, Ask the Match assistant, summary/performance analytics, tactical turning-point detection, caching, security guardrails, and fallback behavior.

---

## 1. AI Architecture

The AI system lives under `backend/src/modules/ai/` plus background queue recovery in `backend/src/jobs/aiCommentary.job.js` and SDK setup in `backend/src/config/gemini.js`:

- `ai.gemini.provider.js`: Isolated `@google/genai` SDK wrapper (`GoogleGenAI`) with per-request `AbortController` timeouts, token ceilings, and bounded exponential backoff retries.
- `ai.context.builder.js` (`MatchContextBuilder`): Reads authoritative MongoDB `Match`, `Innings`, `Ball`, `Team`, and `Player` records via the Phase 4 `calculateInningsScorecard` engine. **Gemini is never used as a score source of truth.**
- `ai.commentary.service.js`: Prioritized commentary generation (`PROFESSIONAL`, `ENERGETIC`, `ANALYTICAL`, `SHORT`), idempotency deduplication, stale-sequence guarding, contradiction checking, and Phase 5 `OutboxEvent` broadcasting.
- `ai.conversation.service.js`: Ownership-enforced `AIConversation` management, prompt-injection defense, score contradiction verifier, history windowing, and per-user rate limiting.
- `ai.analysis.service.js`: Authoritative match summaries (`AISummaryRecord`), phase/batting/bowling analytics, player/team splits, and evidence-backed turning points (zero fabricated win probabilities).
- `ai.cache.service.js`: Single-instance sequence-scoped TTL cache invalidated atomically on scoring updates.
- `ai.fallback.service.js`: Deterministic fallback templates, factual fallback Q&A responder, and signal extractor.

---

## 2. Gemini Configuration & Environment Variables

Configured and Zod-validated in `backend/src/config/env.js` and instantiated in `backend/src/config/gemini.js`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | `""` | Server-side API credential (never exposed to frontend or `VITE_*`). |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Target `@google/genai` SDK model identifier. |
| `AI_ENABLED` | `true` | Master toggle for backend AI provider usage. |
| `AI_COMMENTARY_ENABLED` | `true` | Enables live asynchronous delivery commentary generation. |
| `AI_ANALYSIS_ENABLED` | `true` | Enables AI-enhanced summaries, insights, and Q&A prose. |
| `AI_REQUEST_TIMEOUT_MS` | `15000` | Per-call timeout ceiling (`1000`–`60000` ms). |
| `AI_MAX_OUTPUT_TOKENS` | `500` | Maximum output token cap passed to Gemini (`50`–`4096`). |
| `AI_CACHE_TTL_SECONDS` | `300` | Cache TTL for match analysis and insight snapshots. |
| `AI_MAX_QUESTIONS_PER_MINUTE` | `10` | Per-user sliding-window Ask the Match limit. |

---

## 3. Match Context Builder

`buildMatchContext(matchId)` retrieves:
- Match metadata, teams, venue, tournament, toss, status, and latest committed `sequenceNumber`.
- Active & completed innings summaries using legal ball counts (`Wides` & `No-Balls` excluded from legal balls; runs/extras separated cleanly).
- Chase `target`, `runsNeeded`, `ballsRemaining`, and `requiredRunRate` for 2nd-innings limited-overs chases.
- Batting (boundary %, recent pattern, strike rate, dot balls) & bowling (overs, economy, maidens, dot-ball %, boundaries conceded) metrics, partnerships, fall of wickets, powerplay/middle/death phase splits, and capped recent deliveries (`AI_LIMITS.MAX_RECENT_BALLS = 24`).
- `isDataSufficient` flag indicating whether play has begun.

---

## 4. Ball Commentary Workflow & Outbox Delivery

1. `scoringService.recordDelivery` commits the authoritative `Ball`, `Innings`, `Match`, and `OutboxEvent` transaction first.
2. After commit (`notifyOutboxCommitted()`), `scheduleBallCommentaryJob` persists a `PENDING` `AICommentary` marker (`idempotencyKey = comm:<matchId>:<ballId>:<style>:<promptVersion>`) and schedules non-blocking background generation (`recoverPendingCommentaryJobs()` resumes `PENDING` records after server restart).
3. Event prioritization saves cost and latency:
   - **HIGH**: Wickets, 4s, 6s.
   - **MEDIUM**: Over completion balls & extras.
   - **LOW**: Routine dots & singles (deterministic commentary template unless explicitly forced).
4. Generated text is checked for delivery outcome contradictions and rejected if stale beyond `AI_LIMITS.STALE_SEQUENCE_LAG_THRESHOLD` (`8` events).
5. Upon persisting `AICommentary`, an `AI_COMMENTARY_CREATED`, `AI_COMMENTARY_UPDATED`, or `AI_COMMENTARY_FAILED` `OutboxEvent` is enqueued (carrying `payload.ballSequenceNumber` distinct from the Outbox stream sequence) and fanned out over `/ws`.

---

## 5. Ask the Match, Conversations & Analysis Workflows

- **Ask the Match**: Authenticates user, enforces `AI_MAX_QUESTIONS_PER_MINUTE`, checks `detectPromptInjection()`, builds authoritative context, caps history to `8` prior turns, calls Gemini, validates returned `runs/wickets` strings against DB context, persists the turn in `AIConversation`, and returns `sourceReferences` (`match:<id>`, `sequence:<seq>`, `innings:<id>`).
- **Summary & Insights**: Deduplicates summaries by `(match, summaryType, contextSequenceNumber, promptVersion)` in `AISummaryRecord`, identifies tactical turning points (`BIG_OVER`, `COLLAPSE`, `KEY_WICKET`, `PARTNERSHIP`, `COSTLY_SPELL`, `DEATH_OVERS`) with sequence evidence, and leaves `winProbabilityModelAvailable: false` until a calibrated statistical model exists.

---

## 6. REST API Endpoints (`/api/ai`)

- `GET /api/ai/health` — AI module status, model metadata, and provider error counters (no secrets).
- `GET /api/ai/matches/:matchId/commentary` — Paginated AI commentary (`style`, `page`, `limit`).
- `GET /api/ai/matches/:matchId/commentary/latest` — Latest generated commentary entry.
- `POST /api/ai/matches/:matchId/commentary/generate` *(Auth)* — Explicit/idempotent commentary generation.
- `POST /api/ai/matches/:matchId/ask` *(Auth)* — Ask the Match conversational Q&A.
- `GET /api/ai/matches/:matchId/conversations` *(Auth)* — Caller's saved conversations for a match.
- `POST /api/ai/matches/:matchId/conversations` *(Auth)* — Create a new conversation session.
- `GET /api/ai/conversations/:conversationId` *(Auth, Owner only)* — Fetch saved conversation thread.
- `DELETE /api/ai/conversations/:conversationId` *(Auth, Owner only)* — Delete owned conversation.
- `GET /api/ai/matches/:matchId/summary` / `POST /api/ai/matches/:matchId/summary/generate` *(POST Auth)* — Grounded match summary (`CURRENT`, `INNINGS`, `FULL_MATCH`, `TEAM`, `BATTING`, `BOWLING`).
- `GET /api/ai/matches/:matchId/analysis` — Full batting, bowling, phase, and innings comparison metrics.
- `GET /api/ai/matches/:matchId/insights` — Evidence-backed turning points & tactical disclaimer.
- `GET /api/ai/matches/:matchId/players/:playerId/analysis` — Player-specific batting/bowling breakdown.
- `GET /api/ai/matches/:matchId/teams/:teamId/analysis` — Team-specific innings breakdown.

---

## 7. Security, Cache, Fallback & Testing

- **Security**: All `GEMINI_API_KEY` handling remains exclusively backend-side; user questions and commentary are sanitized (`sanitizeUntrustedText`) and treated as untrusted inputs; prompt injections are blocked before calling Gemini; conversations enforce `doc.userId === req.user.id`; AI has zero write access to `Match`/`Innings`/`Ball`/`User`.
- **Caching & Rate Limits**: `aiCacheService` keys entries by scope, match, innings, sequence, variant, model, and prompt version, and invalidates on new deliveries or undos. `aiAskRateLimiter` enforces `AI_MAX_QUESTIONS_PER_MINUTE` per user.
- **Fallback**: Missing API key, disabled AI flags, timeouts, malformed JSON, or score-contradicting responses automatically trigger deterministic fallback templates and explicit `isFallback: true` notices.
- **Testing**: `cd backend && npx vitest run tests/aiIntelligence.test.js` and `cd frontend && npx vitest run src/test/aiIntelligence.test.jsx` mock `@google/genai` and service calls so zero paid Gemini requests execute in CI.

---

## 8. Known Limitations

- Single-instance `aiCacheService`, `aiAskRateLimiter`, and `setTimeout`-based `aiCommentary.job.js` queues operate in-memory per backend node; multi-instance horizontal scaling requires Redis caching/rate-limiting and a distributed job queue (e.g. BullMQ).
- `winProbabilityModelAvailable` remains `false` by design until a historically calibrated model is built and validated.
