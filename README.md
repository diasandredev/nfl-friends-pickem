<div align="center">
  <img src="apps/web/public/icon.svg" alt="NFL Friends Pick'em Logo" width="96" />
  <h1>NFL Friends Pick'em</h1>
  <p>A responsive (desktop &amp; mobile PWA) NFL Pick'em web app for private friend leagues — featuring automatic ESPN schedule &amp; score sync, flexible per-round scoring rules, anti-copy kickoff locks, activity logs, and single-domain edge deployment on Cloudflare Workers + D1.</p>
</div>

---

## Features

### 🏈 Flexible League Formats & ESPN Sync
- **Configurable Competition Scope**: Create leagues for **Playoffs Only** (`PLAYOFFS`), **Regular Season** (`REGULAR_SEASON`), or **Full Season** (`FULL_SEASON`).
- **Automatic ESPN Sync**: Fetches official matchups, kickoff timestamps (stored in UTC and displayed in each user's local timezone), and final scores from the public ESPN scoreboard API — automatically skipping the Pro Bowl and mapping Wild Card through Super Bowl.
- **Lightweight Edge Sync**: Daily scheduled cron (`0 9 * * *`), 6-hour on-demand stale sync, idempotent D1 upserts (skipping unchanged games), plus a manual **Sync ESPN** trigger for commissioners.

### 🏆 Customizable Scoring Engine (`calculateGamePoints`)
1. **Criterion A — Winner Pick (Base):** `+3 pts` (`points_winner`), awarded independently from score bonuses.
2. **Criterion B — Score Precision Bonuses:**
   - **Exact Score (both teams):** `+4 pts` (`points_exact_score`).
   - **Exact Score (1 team):** `+2 pts` (`points_one_team_exact`), awarded even if the winner pick was wrong.
   - **Close Margin / Fallback:** configurable between **Fixed Margin** (`±2 pts` by default → `+1 pt`) or **Closest in Pool** (awarded when nobody in the pool hits an exact team score).
3. **Per-Team vs. Exclusive Bonus Stacking (`bonus_stacking_mode`):**
   - **Per-Team (`PER_TEAM`):** When both teams aren't exact, evaluates each team independently (e.g., 1 exact team + other team within margin, or 2 teams within margin).
   - **Exclusive (`EXCLUSIVE_TIER`):** Awards only the highest bonus tier achieved.
4. **Per-Round Multipliers (`round_multipliers`) & 1-Click Presets:**
   - Configure custom multipliers per stage (e.g., **Super Bowl 2x**) with 1-click presets (**Especial** / **Clássico**) — no redeployment needed. Changing weights automatically recalculates all finished games.

### 🔒 Anti-Copy Privacy & Commissioner Controls
- **Server-Enforced Kickoff Lock**: Predictions can only be submitted or edited while `status = 'OPEN'` and `NOW() < kickoff_at` (validated in UTC on the Worker), with ties disallowed (`predicted_home_score != predicted_away_score`).
- **Configurable Reveal Policy**: Reveal everyone's picks automatically at kickoff (`AUTO_ON_KICKOFF`) or manually game-by-game (`MANUAL_BY_ADMIN`).
- **Full League Management**: Edit matchups/kickoffs, close games manually, promote/remove members, update settings/password/deadline, or delete the pool.

### 📱 Mobile-First PWA & Quick Invites
- **Batch Prediction Saving**: Fill out multiple games in a week/round and save them atomically via `PUT /api/pools/:poolId/predictions/batch`.
- **WhatsApp Invite Sharing**: One-click formatted invite message with league code (`NFL-XXXX`), direct join link (`/?join=CODE`), and join deadline.

---

## Architecture

```text
nfl-friends-pickem/
├── packages/
│   └── shared/      # Shared TypeScript types, Zod schemas, 32-team NFL catalog, and calculateGamePoints
├── apps/
│   ├── server/      # Cloudflare Worker (Hono) + Cloudflare D1 + Better Auth (Google OAuth) + SQL migrations
│   └── web/         # React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query (mobile-first PWA + desktop)
└── package.json     # Bun workspaces
```

---

## API Routes (Hono)

- `GET /api/health` — Healthcheck
- `GET /api/auth/providers` & `/api/auth/*` — Google OAuth via Better Auth (plus localhost-only dev bypass)
- `GET /api/me` — Authenticated user profile
- `GET /api/pools` — List pools the user belongs to
- `POST /api/pools` — Create a pool (generates `invite_code`, PBKDF2-SHA256 password hash, `join_deadline`, `scoring_config`, and initial ESPN sync)
- `POST /api/pools/join` — Join a pool with `invite_code`, deadline check, and password verification
- `GET /api/pools/:poolId` — Pool details, games (with anti-copy visibility filter), members, and standings
- `PATCH /api/pools/:poolId` & `DELETE /api/pools/:poolId` — Update pool settings (with automatic score recalculation) or delete pool
- `PATCH /api/pools/:poolId/members/:userId` & `DELETE /api/pools/:poolId/members/:userId` — Promote/demote commissioners, remove a member, or leave pool (`me`)
- `GET /api/pools/:poolId/leaderboard` — Overall or filtered (`?round=`, `?week=`) standings
- `GET /api/pools/:poolId/logs` — Pool activity &amp; audit logs (prediction scores masked server-side until revealed)
- `POST /api/pools/:poolId/sync` — Commissioner triggers immediate ESPN sync
- `PUT /api/pools/:poolId/games/:gameId/prediction` & `PUT /api/pools/:poolId/predictions/batch` — Save single or batch predictions before kickoff
- `GET /api/pools/:poolId/games/:gameId/predictions` — List game predictions respecting visibility rules
- `PATCH /api/pools/:poolId/games/:gameId` — Commissioner updates teams, kickoff, status, or manual reveal
- `POST /api/pools/:poolId/games/:gameId/finish` — Commissioner manually finishes a game and scores predictions atomically via `db.batch`

---

## Getting Started

### Prerequisites
- [Bun](https://bun.sh/) (v1.1+)
- A Cloudflare account for production deploys

### Local Development

1. **Clone & install dependencies:**
   ```bash
   git clone https://github.com/diasandredev/nfl-friends-pickem.git
   cd nfl-friends-pickem
   bun install
   ```

2. **Configure environment files:**
   - Copy `.env.example` to `.env` (leave `VITE_API_URL` empty to use the Vite `/api` proxy).
   - Copy `apps/server/.dev.vars.example` to `apps/server/.dev.vars` (includes `DEV_AUTH_BYPASS=true` for instant local sign-in on `http://localhost:5173`).

3. **Apply local D1 migrations:**
   ```bash
   bun run migrations:local
   ```

4. **Run backend & frontend (two terminals):**
   ```bash
   bun run dev:server   # Worker + local D1 on http://127.0.0.1:8787
   bun run dev:web      # Vite on http://localhost:5173 (proxies /api -> 8787)
   ```

5. Open `http://localhost:5173`.

---

## Deployment (Cloudflare Workers + D1)

1. Authenticate Wrangler and create your D1 database:
   ```bash
   bunx wrangler login
   bunx wrangler d1 create nfl-friends-pickem --config apps/server/wrangler.jsonc
   ```

2. Update `account_id` and `database_id` in `apps/server/wrangler.jsonc`.

3. Apply remote D1 migrations:
   ```bash
   bun run migrations:remote
   ```

4. Configure Worker secrets:
   ```bash
   bunx wrangler secret put BETTER_AUTH_SECRET --config apps/server/wrangler.jsonc
   bunx wrangler secret put BETTER_AUTH_URL --config apps/server/wrangler.jsonc

   # Google OAuth (required in production)
   bunx wrangler secret put GOOGLE_CLIENT_ID --config apps/server/wrangler.jsonc
   bunx wrangler secret put GOOGLE_CLIENT_SECRET --config apps/server/wrangler.jsonc
   ```
   In **Google Cloud Console**, add the following **Authorized redirect URI**:
   ```text
   https://<your-worker-url>.workers.dev/api/auth/callback/google
   ```

5. Build and deploy frontend + Worker together:
   ```bash
   bun run deploy
   # Or upload a preview version first:
   bun run deploy:preview
   ```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev:server` | Start local Cloudflare Worker + local D1 (`http://127.0.0.1:8787`) |
| `bun run dev:web` | Start Vite dev server (`http://localhost:5173`) |
| `bun run build` | Build the frontend for production (`apps/web/dist`) |
| `bun run typecheck` | Strict TypeScript check across `shared`, `server`, and `web` |
| `bun run test` | Run Vitest suites (`shared` and `server`) |
| `bun run migrations:local` | Apply D1 SQL migrations locally |
| `bun run migrations:remote` | Apply D1 SQL migrations to production D1 |
| `bun run deploy` | Build frontend and deploy Worker + Static Assets to Cloudflare |
| `bun run deploy:preview` | Build frontend and upload a Cloudflare preview version |

---

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS, TanStack Query, React Router, Lucide Icons, Sonner
- **Backend:** Cloudflare Workers, Hono, Cloudflare D1 (SQLite), Better Auth (`kysely-d1`), Zod
- **Runtime:** Bun workspaces

## License

This project is private and proprietary.
