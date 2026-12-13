-- Add competition_scope, last_synced_at, regular-season support, and unique external_game_id per pool
PRAGMA foreign_keys = OFF;

ALTER TABLE pools ADD COLUMN competition_scope TEXT NOT NULL DEFAULT 'PLAYOFFS'
  CHECK (competition_scope IN ('PLAYOFFS', 'REGULAR_SEASON', 'FULL_SEASON'));

ALTER TABLE pools ADD COLUMN last_synced_at TEXT;

CREATE TABLE games_new (
  id TEXT PRIMARY KEY NOT NULL,
  pool_id TEXT NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
  external_game_id TEXT,
  round TEXT NOT NULL CHECK (round IN ('REGULAR_SEASON', 'WILD_CARD', 'DIVISIONAL', 'CONFERENCE', 'SUPER_BOWL')),
  round_order INTEGER NOT NULL,
  season_type INTEGER NOT NULL DEFAULT 3 CHECK (season_type IN (2, 3)),
  week_number INTEGER NOT NULL DEFAULT 1,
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
      AND (round = 'REGULAR_SEASON' OR actual_home_score != actual_away_score)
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
  ),
  UNIQUE (pool_id, external_game_id)
);

INSERT INTO games_new (
  id, pool_id, external_game_id, round, round_order, season_type, week_number,
  conference, label, home_team, away_team, home_seed, away_seed, kickoff_at,
  status, actual_home_score, actual_away_score, created_at, updated_at
)
SELECT
  id,
  pool_id,
  external_game_id,
  round,
  round_order,
  3,
  CASE round
    WHEN 'WILD_CARD' THEN 1
    WHEN 'DIVISIONAL' THEN 2
    WHEN 'CONFERENCE' THEN 3
    WHEN 'SUPER_BOWL' THEN 4
    ELSE 1
  END,
  conference,
  label,
  home_team,
  away_team,
  home_seed,
  away_seed,
  kickoff_at,
  status,
  actual_home_score,
  actual_away_score,
  created_at,
  updated_at
FROM games;

DROP TABLE games;
ALTER TABLE games_new RENAME TO games;

CREATE INDEX IF NOT EXISTS idx_games_pool_round ON games(pool_id, round_order);
CREATE INDEX IF NOT EXISTS idx_games_pool_status ON games(pool_id, status);
CREATE INDEX IF NOT EXISTS idx_games_pool_week ON games(pool_id, season_type, week_number);

PRAGMA foreign_keys = ON;
