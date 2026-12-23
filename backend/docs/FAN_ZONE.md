# Phase 8 — Fan Zone, Real-Time Live Chat & AI Moderation

This document details the architecture, REST APIs, WebSocket room events, AI + deterministic layered moderation pipeline, anti-spam protection, live polls, and moderation controls for **Krikbuzz Live**.

---

## 1. Architecture Overview

- **Unified WebSocket Server**: Reuses the single Phase 5 `/ws` engine ([wsServer.js](../src/websocket/wsServer.js)) attached to the main Express HTTP server. No separate WebSocket server exists.
- **Room Scopes**:
  - `MATCH_ROOM`: Live match supporter discussions linked 1:1 with `Match`.
  - `TOURNAMENT_ROOM`: Series/tournament-wide rooms linked 1:1 with `Tournament`.
  - `GENERAL_FAN_ZONE`: Persistent general cricket lounge (`slug: "general-fan-zone"`).
- **Post-Commit Outbox Integration**: Chat message mutations (`CREATED`, `UPDATED`, `DELETED`, `FLAGGED`, `REACTION_UPDATED`, `ANNOUNCEMENT_CREATED`, `POLL_*`, `MODERATION_ACTION`) enqueue an `OutboxEvent` using the room's atomic monotonic `nextSequenceNumber`, ensuring strict per-room sequence ordering and reconnect replay recovery without colliding with match scoring sequences.
- **XSS Safety**: All user-submitted text is stripped of HTML tags & control characters on ingest (`sanitizePlainText`) and rendered in React as plain text nodes (never `dangerouslySetInnerHTML`), with safe `@username` mention highlighting.

---

## 2. MongoDB Models

| Model | Purpose & Key Indexes |
| --- | --- |
| `ChatRoom` | `name`, `slug` (unique), `type`, optional `match` / `tournament` refs (partial unique per room type), `isActive`, `isReadOnly`, `nextSequenceNumber`. |
| `ChatMessage` | `room` + `_id` cursor index, `sender` ref (`User`), `content`, `messageType` (`TEXT`\|`SYSTEM`\|`ANNOUNCEMENT`), `parentMessage`, `mentions`, `status` (`ACTIVE`\|`FLAGGED`\|`HIDDEN`\|`DELETED`), `moderationStatus`, `reactionsSummary`, `sequenceNumber`, `editedAt`, `deletedAt`. |
| `MessageReaction` | Unique `{ message, user, reactionType }` covering `LIKE`, `LOVE`, `LAUGH`, `FIRE`, `SAD`, `WOW`. |
| `MessageReport` | Partial unique active report `{ message, reporter, status: 'PENDING' }` preventing duplicate active reports from the same user. |
| `ChatModerationLog` | Immutable audit history of auto-flags, blocks, hides, restores, deletes, dismissals, mutes, unmutes, and suspensions. |
| `ChatPoll` | `room`, `question`, `options` (`id`, `label`, `voteCount`), `allowVoteChange`, `startsAt`, `endsAt`, `status` (`SCHEDULED`\|`ACTIVE`\|`CLOSED`\|`CANCELLED`), `totalVotes`. |
| `PollVote` | Unique `{ poll, user }` enforcing strictly 1 vote per user per poll, with server-computed vote count increments/decrements on vote change. |
| `User` (extended) | Added `chatStatus` (`ACTIVE`\|`MUTED`\|`SUSPENDED`), `mutedUntil` (auto-expires when past), `moderationReason`. |

---

## 3. REST API Endpoints

### Public Read Endpoints
- `GET /api/chat/rooms` — Auto-provisions missing default general/match/tournament rooms and returns active rooms with live `onlineCount`.
- `GET /api/chat/rooms/:roomId` — Returns single room metadata + `onlineCount`.
- `GET /api/chat/rooms/:roomId/messages?cursor=<objectId>&limit=30` — Cursor-based pagination returning chronological oldest-to-newest batches alongside `nextCursor` and `hasMore`. Deleted messages mask content as `[Message deleted]`; hidden messages mask as `[Message hidden by moderator]`.
- `GET /api/chat/rooms/:roomId/polls` — Lists room polls (auto-closing expired polls) and includes the authenticated user's `userVote` when signed in.

### Authenticated User Endpoints (`Bearer <JWT>`)
- `GET /api/chat/me/status` — Returns caller's `chatStatus`, `mutedUntil`, and `moderationReason` (automatically lifting expired mutes).
- `POST /api/chat/rooms/:roomId/messages` — Validates body, enforces `chatWriteRateLimiter`, sliding-window spam guard, mute/suspension check, layered moderation, same-room parent validation, and publishes outbox event.
- `PATCH /api/chat/messages/:messageId` — Author edit within `15` minutes (or moderator override).
- `DELETE /api/chat/messages/:messageId` — Soft-deletes author's message with `[Message deleted]` placeholder and audit entry.
- `POST /api/chat/messages/:messageId/reactions` — Adds reaction idempotently (`{ reactionType }`) and updates `reactionsSummary`.
- `DELETE /api/chat/messages/:messageId/reactions/:reactionType` — Removes caller's reaction and updates `reactionsSummary`.
- `POST /api/chat/messages/:messageId/report` — Submits moderation report (`SPAM`, `HARASSMENT`, `HATE_SPEECH`, `THREATS`, `SCAM_OR_PHISHING`, `PERSONAL_INFORMATION`, `OFF_TOPIC`, `OTHER`).
- `POST /api/chat/polls/:pollId/vote` — Atomic single-vote or allowed vote-switch inside server deadline.

### Moderator & Admin Endpoints (`ADMIN` or `MODERATOR`)
Mounted under `/api/admin/chat/*`:
- `GET /api/admin/chat/reports` — Lists pending user reports.
- `GET /api/admin/chat/flagged` — Lists `FLAGGED` and `HIDDEN` messages.
- `GET /api/admin/chat/audit-logs` — Recent moderation audit trail.
- `POST /api/admin/chat/rooms` — Creates custom room.
- `POST /api/admin/chat/polls` — Creates live poll inside a room.
- `POST /api/admin/chat/messages/:messageId/hide` — Hides message (`[Message hidden by moderator]`) + actions linked report.
- `POST /api/admin/chat/messages/:messageId/restore` — Restores `FLAGGED`/`HIDDEN` message to `ACTIVE`.
- `DELETE /api/admin/chat/messages/:messageId` — Soft-deletes message as moderator.
- `POST /api/admin/chat/reports/:reportId/dismiss` — Dismisses report with reason.
- `POST /api/admin/chat/users/:userId/mute` — Applies timed mute (`durationMinutes`, auto-expires).
- `POST /api/admin/chat/users/:userId/unmute` — Lifts mute/suspension manually.
- `POST /api/admin/chat/users/:userId/suspend` — Suspends user chat privileges.

---

## 4. WebSocket Room Contract (`/ws`)

All room events reuse the versioned envelope (`version: 1`, `eventId`, `roomId`, `sequenceNumber`, `timestamp`, `payload`).

### Client Messages
- `JOIN_ROOM` `{ roomId, lastSequenceNumber? }` — Registers replay buffer, streams missed `OutboxEvent` records or sends room snapshot (`CHAT_ROOM_UPDATED` + `SUBSCRIBED`), and broadcasts `CHAT_USER_JOINED`.
- `LEAVE_ROOM` `{ roomId }` — Leaves room and broadcasts `CHAT_USER_LEFT`.
- `TYPING_START` / `TYPING_STOP` `{ roomId }` — Requires authenticated WS ticket; throttled (`2000ms`), auto-clears after `4.5s` or disconnect.
- `SEND_MESSAGE`, `EDIT_MESSAGE`, `DELETE_MESSAGE`, `ADD_REACTION`, `REMOVE_REACTION`, `SEND_POLL_VOTE` — Authenticated via single-use `WsTicket` (`state.auth.userId` & `state.auth.role` derived server-side).

### Server Events
`CHAT_MESSAGE_CREATED`, `CHAT_MESSAGE_UPDATED`, `CHAT_MESSAGE_DELETED`, `CHAT_MESSAGE_FLAGGED`, `CHAT_REACTION_UPDATED`, `CHAT_TYPING_UPDATED`, `CHAT_USER_JOINED`, `CHAT_USER_LEFT`, `CHAT_ROOM_UPDATED`, `CHAT_ANNOUNCEMENT_CREATED`, `CHAT_POLL_CREATED`, `CHAT_POLL_UPDATED`, `CHAT_POLL_VOTE_UPDATED`, `CHAT_POLL_CLOSED`, `CHAT_MODERATION_ACTION`.

---

## 5. Layered AI Moderation & Anti-Spam Policy

1. **Layer 1 — Deterministic Validation**:
   - Strips unsafe HTML, enforces `500`-char ceiling and max `5` `@mentions`.
   - Blocks suspicious phishing/shortener links (`bit.ly`, `tinyurl`, free-crypto/airdrop scams), excessive repeated character floods, and clear threats/slurs.
   - Flags personal information leaks (emails, phone-like patterns) into moderator `FLAGGED` review queue.
   - Preserves healthy cricket criticism, team rivalry, and banter as `ALLOW`.
2. **Layer 2 — Server-Side Gemini AI (`GEMINI_API_KEY`)**:
   - Runs strictly server-side with `1.8s` timeout and Zod response validation (`category`, `severity`, `confidence`, `decision`, `reason`).
   - On provider timeout/failure/missing key, falls back gracefully to deterministic protection (`DETERMINISTIC_FALLBACK`) without ever downgrading a deterministic `FLAG`.
3. **Anti-Spam Rate Limiter**:
   - Express HTTP `chatWriteRateLimiter` + in-memory sliding-window guard (`5` msgs / `10s`, `30` msgs / `60s`, `15s` identical repeat cooldown per user+room).
   - **Scalability Note**: In-memory sliding windows and single-node WebSocket room maps apply per instance; horizontal scaling requires Redis-backed sliding counters and Redis Pub/Sub.
