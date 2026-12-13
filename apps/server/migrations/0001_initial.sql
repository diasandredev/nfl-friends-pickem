-- NFL Friends Sweepstakes (Bolão dos Playoffs da NFL) — Cloudflare D1 (SQLite) Schema
PRAGMA foreign_keys = ON;

-- 1. Usuários (Better Auth + Google OAuth)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  avatar_url TEXT,
  emailVerified INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY NOT NULL,
  expiresAt TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  ipAddress TEXT,
  userAgent TEXT,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_session_userId ON session(userId);
CREATE INDEX IF NOT EXISTS idx_session_token ON session(token);

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY NOT NULL,
  accountId TEXT NOT NULL,
  providerId TEXT NOT NULL,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accessToken TEXT,
  refreshToken TEXT,
  idToken TEXT,
  accessTokenExpiresAt TEXT,
  refreshTokenExpiresAt TEXT,
  scope TEXT,
  password TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_userId ON account(userId);

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expiresAt TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_verification_identifier ON verification(identifier);

-- 2. Bolões (Pools)
CREATE TABLE IF NOT EXISTS pools (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  season_year INTEGER NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  join_password_hash TEXT NOT NULL,
  join_deadline TEXT NOT NULL,
  scoring_config_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pools_creator_id ON pools(creator_id);
CREATE INDEX IF NOT EXISTS idx_pools_invite_code ON pools(invite_code);

-- 3. Participantes do Bolão (Pool Members)
CREATE TABLE IF NOT EXISTS pool_members (
  pool_id TEXT NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('ADMIN', 'MEMBER')),
  joined_at TEXT NOT NULL,
  PRIMARY KEY (pool_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_pool_members_user_id ON pool_members(user_id);

-- 4. Jogos e Fases dos Playoffs (Games)
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY NOT NULL,
  pool_id TEXT NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
  external_game_id TEXT,
  round TEXT NOT NULL CHECK (round IN ('WILD_CARD', 'DIVISIONAL', 'CONFERENCE', 'SUPER_BOWL')),
  round_order INTEGER NOT NULL,
  conference TEXT NOT NULL CHECK (conference IN ('AFC', 'NFC', 'NFL')),
  label TEXT NOT NULL,
  home_team TEXT,
  away_team TEXT,
  home_seed INTEGER CHECK (home_seed IS NULL OR (home_seed >= 1 AND home_seed <= 7)),
  away_seed INTEGER CHECK (away_seed IS NULL OR (away_seed >= 1 AND away_seed <= 7)),
  kickoff_at TEXT,
  status TEXT NOT NULL DEFAULT 'LOCKED' CHECK (status IN ('LOCKED', 'OPEN', 'IN_PROGRESS', 'FINISHED')),
  actual_home_score INTEGER CHECK (actual_home_score IS NULL OR actual_home_score >= 0),
  actual_away_score INTEGER CHECK (actual_away_score IS NULL OR actual_away_score >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    status != 'FINISHED'
    OR (
      actual_home_score IS NOT NULL
      AND actual_away_score IS NOT NULL
      AND actual_home_score != actual_away_score
    )
  ),
  CHECK (
    status != 'OPEN'
    OR (
      home_team IS NOT NULL
      AND away_team IS NOT NULL
      AND home_team != away_team
      AND kickoff_at IS NOT NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_games_pool_round ON games(pool_id, round_order);
CREATE INDEX IF NOT EXISTS idx_games_pool_status ON games(pool_id, status);

-- 5. Palpites (Predictions)
CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY NOT NULL,
  pool_id TEXT NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  predicted_home_score INTEGER NOT NULL CHECK (predicted_home_score >= 0),
  predicted_away_score INTEGER NOT NULL CHECK (predicted_away_score >= 0),
  points_winner INTEGER,
  points_score_bonus INTEGER,
  points_total INTEGER,
  score_tier TEXT CHECK (
    score_tier IS NULL
    OR score_tier IN ('EXACT_SCORE', 'ONE_TEAM_EXACT', 'CLOSE_MARGIN', 'CLOSEST_POOL', 'NONE')
  ),
  score_breakdown_json TEXT,
  scored_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (predicted_home_score != predicted_away_score),
  UNIQUE (pool_id, game_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_predictions_game_id ON predictions(game_id);
CREATE INDEX IF NOT EXISTS idx_predictions_pool_user ON predictions(pool_id, user_id);
