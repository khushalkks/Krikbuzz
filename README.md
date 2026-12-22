# Krikbuzz Live

A real-time cricket intelligence, interactive prediction, and fan community web application organized into dedicated `frontend/` and `backend/` workspaces.

## Repository Structure

```text
Criket/
├── frontend/              # React 19 + Vite + Tailwind CSS Daylight Studio UI
├── backend/               # Node.js + Express + Mongoose + WebSocket backend
├── FRONTEND_STATUS.md     # Frontend completion tracker & audit report
├── BACKEND_STATUS.md      # Backend phase status & integration tracker
└── README.md
```

## Frontend (`frontend/`)

- **Project Overview Landing Page (`/`)** — Platform architecture, 3-step telemetry workflow, 6-module feature directory, featured match spotlight, and cricket news.
- **Live Scores Hub (`/live`)** — Format-filterable (`ALL`, `T20`, `ODI`, `TEST`) live scoreboards and upcoming fixtures.
- **Match Centre (`/match/:matchId`)** — Large scoreboard, batters/bowler telemetry, last 6 balls, and Overview, Scorecard, Commentary, and Recharts Analytics tabs.
- **Over Predictions (`/predictions`)** — Next-over (`0-5`, `6-10`, `11+`) prediction arena with countdown locking, points, and history.
- **Leaderboard (`/leaderboard`)** — Top 3 podium and ranked predictors list.
- **Live Fan Zone (`/fan-zone`)** — Multi-room supporters lounge with live fan count and timestamped chat.
- **Ask Krikbuzz AI (`/ask-ai`)** — Conversational cricket analyst with suggested prompts and session history.
- **Authentication & Profile (`/login`, `/signup`, `/profile`)** — Validated login/signup forms, favorite team preferences, achievement cards, and prediction history.

### Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend verification:

```bash
cd frontend
npm test
npm run lint
npm run build
```

## Backend (`backend/`)

Phase 1 foundation includes:

- ES module Express server with `helmet`, `cors`, `morgan`, and `express-rate-limit`
- Zod-validated environment configuration (`backend/.env.example`)
- MongoDB Atlas connection management via Mongoose
- `GET /api/health` returning non-sensitive application and database status
- Centralized 404 & global error handling and graceful `SIGINT`/`SIGTERM` shutdown

### Run Backend

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

Backend tests:

```bash
cd backend
npm test
```

See [backend/README.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/README.md) for full backend setup and environment documentation.
