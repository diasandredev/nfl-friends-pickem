-- Transparent pool activity & audit logs (scores masked server-side until game predictions are revealed)
CREATE TABLE IF NOT EXISTS pool_activity_logs (
  id TEXT PRIMARY KEY NOT NULL,
  pool_id TEXT NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
  actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT REFERENCES games(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pool_activity_logs_pool_created
  ON pool_activity_logs(pool_id, created_at DESC);
