# Krikbuzz Live — Backend

Node.js + Express + Mongoose + WebSocket backend for **Krikbuzz Live**.

---

## Architecture

The backend follows a layered ES-module architecture with thin controllers, Zod validation, and isolated services:

```text
backend/
├── .env.example
├── package.json
├── README.md
├── src/
│   ├── app.js                     # Express middleware, CORS, Helmet, Morgan, rate limit, routes, error handlers
│   ├── server.js                  # HTTP server startup, DB connection, graceful shutdown (SIGINT/SIGTERM)
│   ├── config/
│   │   ├── env.js                 # Zod-validated environment configuration
│   │   └── database.js            # Mongoose MongoDB Atlas connection & status helpers
│   ├── constants/
│   │   ├── appConstants.js        # Mongoose readyState map, USER_ROLES, rate-limit configs
│   │   └── httpStatus.js          # HTTP status code constants
│   ├── controllers/
│   │   ├── authController.js      # Register, login, getMe, logout, adminStatusCheck
│   │   └── healthController.js
│   ├── middleware/
│   │   ├── authMiddleware.js      # authenticateUser (JWT) & authorizeRoles (RBAC)
│   │   ├── errorHandler.js        # 404 notFoundHandler & centralized errorHandler
│   │   ├── rateLimiter.js         # apiRateLimiter & authRateLimiter
│   │   └── validateRequest.js     # Zod body validation middleware
│   ├── models/
│   │   └── User.js                # Mongoose User schema with bcrypt hashing & toSafeUser()
│   ├── routes/
│   │   ├── authRoutes.js          # /api/auth/*
│   │   ├── healthRoutes.js        # GET /api/health
│   │   └── index.js
│   ├── scripts/
│   │   └── seedAdmin.js           # Controlled server-side script for initial ADMIN provisioning
│   ├── services/
│   │   ├── authService.js         # Registration, login, profile lookup, stateless logout
│   │   └── healthService.js
│   ├── utils/
│   │   ├── ApiError.js
│   │   ├── asyncHandler.js
│   │   └── jwt.js                 # signAuthToken & verifyAuthToken (JWT_SECRET + JWT_EXPIRES_IN)
│   ├── validators/
│   │   └── authValidators.js      # registerSchema & loginSchema (Zod)
│   └── websocket/                 # Native ws server & room broadcast handlers (Phase 3+)
└── tests/
    ├── auth.test.js               # 12+ auth & RBAC verification tests
    ├── databaseAndServer.test.js
    └── healthAndApp.test.js
```

---

## Installation & Environment Setup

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
| `JWT_SECRET` | `""` | Required secret key for signing/verifying JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | Token expiry duration passed to `jsonwebtoken` |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin for the frontend |
| `GEMINI_API_KEY` | `""` | Gemini API key for Ask Krikbuzz AI (Phase 3+) |

---

## JWT Configuration, Token Storage & Authorization Rules

- **JWT Configuration**: Tokens are signed using `JWT_SECRET` with expiry `JWT_EXPIRES_IN` (default `7d`). Missing, malformed, or expired tokens are rejected with `401 Unauthorized`. Password hashes are excluded from queries (`select: false`) and stripped via `toSafeUser()` so hashes are never returned in responses.
- **Frontend Token-Storage Strategy**: The React frontend stores **only** the signed JWT access token in `window.sessionStorage` (`krikbuzz_auth_token`) via [apiClient.js](file:///c:/Users/ps034/OneDrive/Desktop/Criket/frontend/src/services/apiClient.js) and re-hydrates the user object on load using `GET /api/auth/me`. Passwords and secrets are never stored in `localStorage` or `sessionStorage`, and tokens are never logged. On logout or `401`, the client discards the stored token.
- **Authorization Rules**:
  - Public registration (`POST /api/auth/register`) always enforces `role: "USER"` and ignores any client-supplied `role`, `points`, or `predictionStreak`.
  - Protected routes use `authenticateUser` (`Authorization: Bearer <token>`) and optional `authorizeRoles('ADMIN')` for admin-only endpoints.
  - There is **no public admin registration**. Provision the first admin account safely via CLI:

    ```bash
    ADMIN_NAME="Studio Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="StrongPassword123" npm run seed:admin
    ```

---

## Available API Endpoints

### Health
- `GET /api/health` — Returns application status, ISO timestamp, database status, and environment.

### Authentication & Authorization (`/api/auth`)

#### `POST /api/auth/register` (Rate-limited)
Creates a new `USER` account and returns a JWT + safe user object.

Request:
```json
{
  "name": "Aarav Mehta",
  "email": "aarav@example.com",
  "password": "Password123"
}
```
Response (`201 Created`):
```json
{
  "success": true,
  "status": "authenticated",
  "message": "Account created successfully",
  "token": "<jwt-token>",
  "user": {
    "id": "665...",
    "name": "Aarav Mehta",
    "username": "aarav_4812",
    "handle": "@aarav_4812",
    "email": "aarav@example.com",
    "role": "USER",
    "avatar": "",
    "favoriteTeam": "India (IND)",
    "points": 0,
    "predictionStreak": 0
  }
}
```

#### `POST /api/auth/login` (Rate-limited)
Verifies credentials with bcrypt and returns a signed JWT + safe user object (or generic `401 Invalid email or password`).

Request:
```json
{
  "email": "aarav@example.com",
  "password": "Password123"
}
```
Response (`200 OK`): Same `{ success, status, message, token, user }` contract.

#### `GET /api/auth/me` (Protected: `Bearer <token>`)
Returns the currently authenticated user's safe profile (`{ success: true, user }`).

#### `POST /api/auth/logout`
Stateless logout contract (`200 OK`): informs the client to discard its stored JWT token (does not falsely claim server-side JWT revocation).

#### `GET /api/auth/admin-check` (Protected: `USER` denied with `403`, `ADMIN` allowed with `200`)
Verifies role-based access control for admin-only endpoints.

---

## Development Commands

```bash
npm run dev        # Start development server with nodemon
npm start          # Start production server
npm test           # Run Vitest + Supertest suite
npm run seed:admin # Provision initial ADMIN account via environment variables
```
