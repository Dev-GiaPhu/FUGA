CREATE TABLE IF NOT EXISTS game_asset_records (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_game_asset_records_expires_at
  ON game_asset_records (expires_at);
