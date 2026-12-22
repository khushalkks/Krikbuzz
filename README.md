# Krikbuzz Live

A real-time cricket intelligence, interactive prediction, and fan community web application built with React, Vite, Tailwind CSS, Framer Motion, and Recharts.

## Overview

**Krikbuzz Live** delivers a soft, eye-friendly multi-colour daylight studio interface where every major capability lives on its own dedicated page:

- **Project Overview Landing Page (`/`)** — Introduces the platform architecture, 3-step live telemetry workflow, modular feature directory, featured match spotlight, and editorial cricket dispatches.
- **Live Scores Hub (`/live`)** — Format-filterable (`ALL`, `T20`, `ODI`, `TEST`) live scoreboards and upcoming fixture countdowns.
- **Match Centre (`/match/:matchId`)** — Large live scoreboard, current batters & bowler telemetry, last 6 balls visualization, and tabbed **Overview**, **Scorecard**, **Commentary**, and **Analytics** (Recharts score worm & over-by-over comparison).
- **Over Predictions (`/predictions`)** — Next-over (`0-5`, `6-10`, `11+`) forecasting arena with live countdown locking states, points tracking, and history.
- **Leaderboard (`/leaderboard`)** — Top 3 champions podium and ranked predictors list with accuracy and active streaks.
- **Live Fan Zone (`/fan-zone`)** — Real-time supporters lounge with live online fan count, team allegiance tags, and timestamped messages.
- **Ask Krikbuzz AI (`/ask-ai`)** — Conversational cricket analyst with suggested tactical prompts and session history.
- **Authentication & Profile (`/login`, `/signup`, `/profile`)** — Responsive login/signup forms with client-side validation, user stats, prediction history, and achievement badges.

## Tech Stack

- **Framework:** React 19 + Vite
- **Routing:** React Router DOM (lazy-loaded route chunks)
- **Styling:** Tailwind CSS (soft daylight multi-colour palette, `Instrument Serif` + `Outfit` + `Plus Jakarta Sans` + `JetBrains Mono`)
- **Icons:** Lucide React
- **Animations:** Framer Motion
- **Charts:** Recharts
- **Linting:** Oxlint

## Project Structure

```text
src/
├── components/
│   ├── common/      # Reusable UI primitives (Badge, Button, Card, BallChip, TeamFlag, states)
│   ├── home/        # Landing & live overview sections
│   └── layout/      # Navbar, responsive Sidebar, and AppLayout shell
├── constants/       # Route paths and navigation metadata
├── hooks/           # useAsyncData, useHomeData, useLiveSocket (WebSocket hook)
├── pages/           # Dedicated single-feature route pages
├── services/        # apiClient, matchService, newsService, communityService, mockData
└── styles/          # Design tokens
```

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start the development server**

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173/` in your browser.

3. **Test, Lint & Production Build**

   ```bash
   npm test
   npm run lint
   npm run build
   ```

## Backend & WebSocket Integration (Optional)

The frontend runs out of the box with separated mock service datasets in `src/services/mockData.js`. To connect a live backend API or WebSocket stream, configure:

```env
VITE_API_BASE_URL=https://your-api.example.com
VITE_WS_URL=wss://your-ws.example.com
```
