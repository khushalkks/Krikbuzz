# Krikbuzz Live

> **Real-Time Cricket Intelligence, Interactive Fan Predictions, AI Tactical Analysis & Supporters Lounge**

Krikbuzz Live is a full-stack web application organized into a clean `frontend/` and `backend/` monorepo. It pairs a **Daylight Studio** React 19 + Vite frontend (multi-colour eye-friendly light theme, editorial italic typography, one dedicated feature per page) with a production-minded **Node.js + Express + Mongoose** backend featuring JWT authentication, role-based access control, Zod validation, and rate-limited security middleware.

---

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Repository Structure](#repository-structure)
3. [Frontend Architecture & Features](#frontend-architecture--features)
4. [Backend Architecture & Security](#backend-architecture--security)
5. [API Reference](#api-reference)
6. [Getting Started](#getting-started)
7. [Environment Configuration](#environment-configuration)
8. [Testing, Linting & Build](#testing-linting--build)
9. [Roadmap](#roadmap)

---

## System Architecture

```mermaid
flowchart LR
  User["Browser (React 19 + Vite)"] -->|"HTTPS / REST JSON\n(Bearer JWT in sessionStorage)"| Client["frontend/src/services/apiClient.js"]
  User -->|"WebSocket\n(useLiveSocket Hook)"| WS["Real-Time Channels\n(broadcast, match:id, predictions, fan-zone:room)"]
  Client -->|"CORS + Helmet + Rate Limit"| Express["backend/src/app.js (Express)"]
  Express --> Routes["Routes (/api/health, /api/auth)"]
  Routes --> Middleware["Zod Validation + authenticateUser + authorizeRoles"]
  Middleware --> Controllers["Thin Controllers"]
  Controllers --> Services["Business Services (healthService, authService)"]
  Services --> Models["Mongoose Models (User + bcryptjs)"]
  Models --> DB[("MongoDB Atlas")]
```

### Key Architectural Principles

- **Separation of Concerns**:
  - **Frontend** strictly separates `pages/`, `components/`, `context/`, `hooks/`, `services/`, `constants/`, and `styles/`. Mock data resides solely in `src/services/mockData.js` and is never mixed into UI components.
  - **Backend** follows a layered ES-module flow: `routes` -> `middleware` (rate limiting, Zod validation, JWT auth, RBAC) -> thin `controllers` -> `services` -> `models` -> MongoDB Atlas.
- **Zero-Secret Client Storage**: Only the stateless JWT token is stored in `window.sessionStorage` (`krikbuzz_auth_token`). Passwords and server secrets are never stored in browser storage.
- **Graceful Fallback & Resilience**:
  - When `VITE_API_BASE_URL` and `VITE_WS_URL` are unset, the frontend runs seamlessly on separated async mock services while `useLiveSocket` remains in `standby` mode.
  - When `MONGODB_URI` is unset on the backend, `/api/health` reports `database.status: "unconfigured"` cleanly without crashing.

---

## Repository Structure

```text
Criket/
├── .gitignore                        # Excludes node_modules, dist, .env, .env.* (preserves .env.example)
├── README.md                         # Project & architecture documentation
├── frontend/                         # React 19 + Vite + Tailwind CSS application
│   ├── index.html                    # Google Fonts (Instrument Serif, Playfair Display, Outfit, Plus Jakarta Sans, JetBrains Mono)
│   ├── package.json
│   ├── tailwind.config.js            # Daylight Studio colour palette & font tokens
│   ├── vite.config.js                # Vite + Vitest jsdom test configuration
│   ├── .oxlintrc.json                # Oxlint React + Oxc rules
│   ├── public/favicon.svg
│   └── src/
│       ├── App.jsx                   # AuthProvider + ErrorBoundary + React.lazy Suspense routes
│       ├── main.jsx
│       ├── index.css                 # Base daylight styles, .editorial-italic, .tabular-nums
│       ├── constants/routes.js       # Centralized route constants & sidebar navigation metadata
│       ├── styles/designTokens.js    # Shared JS theme & Framer Motion tokens
│       ├── context/
│       │   ├── AuthContext.js        # React Context definition
│       │   └── AuthProvider.jsx      # Session hydration (/auth/me), login, register, logout
│       ├── hooks/
│       │   ├── useAuth.js            # AuthContext consumer hook
│       │   ├── useAsyncData.js       # Generic loading/error/refetch hook with AbortController
│       │   ├── useHomeData.js        # Aggregated home/live data hook
│       │   └── useLiveSocket.js      # Isolated WebSocket lifecycle hook
│       ├── services/
│       │   ├── apiClient.js          # Fetch wrapper with Bearer JWT injection & 401 handling
│       │   ├── authService.js        # Login, register, /auth/me, logout service functions
│       │   ├── matchService.js       # Featured, live, upcoming & per-match centre data
│       │   ├── newsService.js        # Latest cricket editorial dispatches
│       │   ├── communityService.js   # Predictions, leaderboard, fan chat, AI & profile services
│       │   ├── serviceUtils.js       # Shared AbortSignal-aware async utilities
│       │   └── mockData.js           # Isolated mock datasets for standalone frontend mode
│       ├── components/
│       │   ├── auth/ProtectedRoute.jsx
│       │   ├── common/               # Badge, BallChip, Button, Card, TeamFlag, Loading/Empty/Error, ErrorBoundary
│       │   ├── home/                 # LandingHero, FeatureDirectory, HeroMatchSection, LiveMatchCards, QuickPredictionsBanner, UpcomingMatches, CricketNewsSection
│       │   ├── layout/               # Navbar, collapsible Sidebar (top X close button), AppLayout (full-width expansion)
│       │   └── match-centre/         # ScoreboardHeader, OverviewTab, ScorecardTab, CommentaryTab, AnalyticsTab
│       ├── pages/                    # One dedicated page per feature + 404 NotFoundPage
│       └── test/                     # Vitest + React Testing Library test suites
└── backend/                          # Node.js + Express + Mongoose ES-module backend
    ├── .env.example
    ├── package.json
    ├── README.md
    ├── src/
    │   ├── app.js                    # Express configuration (Helmet, CORS, Morgan, rate limit, routes, error handlers)
    │   ├── server.js                 # HTTP startup, MongoDB connection, graceful SIGINT/SIGTERM shutdown
    │   ├── config/
    │   │   ├── env.js                # Zod-validated environment loader
    │   │   └── database.js           # Mongoose Atlas connection & status helpers
    │   ├── constants/
    │   │   ├── appConstants.js       # DB_STATES, USER_ROLES, RATE_LIMIT_CONFIG, AUTH_RATE_LIMIT_CONFIG
    │   │   └── httpStatus.js         # Standard HTTP status codes
    │   ├── controllers/
    │   │   ├── authController.js
    │   │   └── healthController.js
    │   ├── middleware/
    │   │   ├── authMiddleware.js     # authenticateUser (JWT) & authorizeRoles (RBAC)
    │   │   ├── errorHandler.js       # 404 notFoundHandler & centralized errorHandler
    │   │   ├── rateLimiter.js        # apiRateLimiter & authRateLimiter
    │   │   └── validateRequest.js    # Zod request body validator
    │   ├── models/
    │   │   └── User.js               # Mongoose User schema with bcryptjs pre-save hash & toSafeUser()
    │   ├── routes/
    │   │   ├── index.js
    │   │   ├── authRoutes.js         # /api/auth/*
    │   │   └── healthRoutes.js       # /api/health
    │   ├── scripts/
    │   │   └── seedAdmin.js          # Controlled CLI script to provision initial ADMIN account
    │   ├── services/
    │   │   ├── authService.js
    │   │   └── healthService.js
    │   ├── utils/
    │   │   ├── ApiError.js
    │   │   ├── asyncHandler.js
    │   │   └── jwt.js                # signAuthToken & verifyAuthToken
    │   ├── validators/
    │   │   └── authValidators.js     # registerSchema & loginSchema
    │   └── websocket/                # Reserved for native ws server (Phase 3+)
    └── tests/
        ├── auth.test.js              # 12 auth, JWT & RBAC tests
        ├── databaseAndServer.test.js # DB error handling & server lifecycle tests
        └── healthAndApp.test.js      # /api/health, 404 & global error handler tests
```

---

## Frontend Architecture & Features

### Daylight Studio Design System
- **Palette**: Soft cool-mist porcelain (`#F4F7FB`) background, crisp `#FFFFFF` cards with gentle pastel tints (`emerald`, `sky`, `violet`, `amber`, `rose`), primary emerald (`#16A34A`), AI violet (`#7C3AED`), ocean blue (`#0284C7`), amber (`#D97706`), and coral (`#E11D48`).
- **Typography**: `Instrument Serif` & `Playfair Display` italic display accents paired with `Outfit` headings, `Plus Jakarta Sans` body text, and `JetBrains Mono` (`tabular-nums`) for live scores, overs, and timestamps.
- **Responsive Shell**: Sticky `Navbar` with search & auth state, collapsible `Sidebar` (desktop & mobile) with a top `X` close button, automatic full-width page expansion when the desktop sidebar is closed, and a mobile bottom navigation bar.

### Dedicated Single-Feature Pages

| Route | Page | Core Capabilities |
| --- | --- | --- |
| `/` | **Overview Landing** | Explains the Krikbuzz Live platform, 3-step workflow, 6-module feature directory, featured match spotlight, and cricket news |
| `/live` | **Live Scores Hub** | Format-filterable (`ALL`, `T20`, `ODI`, `TEST`) live match cards, search filtering, and upcoming fixture countdowns |
| `/match/:matchId` | **Match Centre** | Match-specific live scoreboard, current batters & bowler, last 6 balls, and **Overview**, **Scorecard**, **Commentary**, & **Analytics** (Recharts) tabs |
| `/predictions` | **Over Predictions** | Next-over (`0-5`, `6-10`, `11+`) forecasting with countdown timer, locking state, points/streak header, and history |
| `/leaderboard` | **Leaderboard** | Top 3 champions podium and ranked predictors list with streaks and accuracy |
| `/fan-zone` | **Live Fan Zone** | Multi-room supporters lounge, online fan count, team badges, auto-scroll, and timestamped messages |
| `/ask-ai` | **Ask Krikbuzz AI** | Conversational cricket analyst with suggested tactical prompts, session history, and Clear Chat |
| `/login` & `/signup` | **Authentication** | Responsive validated forms, password visibility toggle, backend JWT login/registration integration |
| `/profile` | **Player Profile** *(Protected)* | Protected via `ProtectedRoute`; displays authenticated user stats, favorite team selector, achievement badges, prediction history, and Sign Out |

---

## Backend Architecture & Security

- **Password Security**: `User` model hashes passwords on save via `bcryptjs` (12 salt rounds), hides password fields with `select: false`, and strips sensitive fields via `toSafeUser()`.
- **Stateless JWT & RBAC**:
  - `JWT_SECRET` and `JWT_EXPIRES_IN` are read exclusively from environment variables.
  - `authenticateUser` validates `Authorization: Bearer <token>` and rejects missing, malformed, or expired tokens (`401`).
  - `authorizeRoles(...roles)` enforces `USER` vs `ADMIN` permissions (`403`).
- **Privilege Escalation Prevention**: `POST /api/auth/register` whitelists input fields via Zod (`registerSchema`) and unconditionally sets `role: "USER"`, `points: 0`, and `predictionStreak: 0`.
- **Admin Provisioning**: No public admin registration exists. Use the controlled server-side CLI (`npm run seed:admin`) with `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
- **HTTP Hardening**: `helmet`, `cors` scoped to `CLIENT_URL`, `morgan` logging, `1mb` JSON limit, `apiRateLimiter` (`/api/*`), stricter `authRateLimiter` (`/api/auth/login` & `/api/auth/register`), centralized 404 & error handlers, and graceful `SIGINT`/`SIGTERM` shutdown.

---

## API Reference

### Implemented Endpoints (Phase 1 & Phase 2)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Application status (`ok`/`degraded`), timestamp, DB status, and `NODE_ENV` |
| `POST` | `/api/auth/register` | Public (Rate-limited) | Validate input via Zod, create `USER`, return `{ success, status, message, token, user }` |
| `POST` | `/api/auth/login` | Public (Rate-limited) | Verify bcrypt password, return `{ success, status, message, token, user }` or generic `401` |
| `GET` | `/api/auth/me` | Protected (`Bearer JWT`) | Return authenticated user's safe profile |
| `POST` | `/api/auth/logout` | Public | Stateless logout contract instructing client to discard stored JWT |
| `GET` | `/api/auth/admin-check` | Protected (`ADMIN`) | Role-based authorization verification endpoint |

> See [backend/README.md](file:///c:/Users/ps034/OneDrive/Desktop/Criket/backend/README.md) for JSON request/response examples and detailed token storage documentation.

---

## Getting Started

### Prerequisites
- Node.js `v20+` (verified on `v22.13.0`)
- npm `v10+`
- MongoDB Atlas cluster URI (optional for Phase 1 health/frontend mock mode; required for persisted auth)

### 1. Start the Backend

```bash
cd backend
npm install
cp .env.example .env
# Add MONGODB_URI and JWT_SECRET in backend/.env
npm run dev
```

The backend listens on `http://localhost:5000` (`GET http://localhost:5000/api/health`).

### 2. Provision Initial Admin (Optional)

```bash
cd backend
ADMIN_NAME="Studio Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="StrongPassword123" npm run seed:admin
```

### 3. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser.

---

## Environment Configuration

### Backend (`backend/.env`)
Copied from `backend/.env.example`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
GEMINI_API_KEY=
```

### Frontend (`frontend/.env`, optional)
Leave unset to run with local mock datasets, or configure to connect the live backend:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_WS_URL=ws://localhost:5000
```

---

## Testing, Linting & Build

### Backend

```bash
cd backend
npm test           # Vitest + Supertest (health, server lifecycle, DB failure, 404, error handler, 12 auth/RBAC tests)
```

### Frontend

```bash
cd frontend
npm test           # Vitest + React Testing Library (hooks, auth validation, protected routes, predictions, match centre)
npm run lint       # Oxlint
npm run build      # Production Vite build
```

---

## Roadmap

- **Phase 1 — Backend Foundation**: Express app, MongoDB Atlas connection, `/api/health`, security middleware, graceful shutdown *(Completed)*
- **Phase 2 — Authentication & Authorization**: Mongoose `User`, bcrypt, JWT, RBAC, frontend `AuthProvider`, `ProtectedRoute` *(Completed)*
- **Phase 3 — Live Matches, Predictions, Leaderboard & Profile Persistence**: REST APIs + Mongoose schemas for matches, predictions, and user profile updates *(Upcoming)*
- **Phase 4 — Native WebSockets (`ws`) & Ask Krikbuzz AI**: Real-time Fan Zone chat/telemetry broadcasts and Gemini AI tactical analyst endpoint *(Upcoming)*
