-- Commissioner control over prediction reveal visibility (pool-wide default + per-game override)
ALTER TABLE pools ADD COLUMN predictions_visibility_mode TEXT NOT NULL DEFAULT 'AUTO_ON_KICKOFF'
  CHECK (predictions_visibility_mode IN ('AUTO_ON_KICKOFF', 'MANUAL_BY_ADMIN'));

ALTER TABLE games ADD COLUMN predictions_revealed INTEGER DEFAULT NULL
  CHECK (predictions_revealed IS NULL OR predictions_revealed IN (0, 1));
