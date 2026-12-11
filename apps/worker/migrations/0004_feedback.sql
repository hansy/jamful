-- Private player feedback for game developers. Write-only for now: there is
-- no read route. `user_id` is set to NULL when the author deletes their
-- account, so the note survives without the identity.
CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  -- Normalized origin + path, same rules as presence URLs.
  game_url TEXT NOT NULL,
  -- Bundled registry game id when the URL matches a registry game, else NULL.
  registry_game_id TEXT,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_feedback_game_url_created ON feedback (game_url, created_at DESC);
CREATE INDEX idx_feedback_registry_game_created ON feedback (registry_game_id, created_at DESC);
CREATE INDEX idx_feedback_user ON feedback (user_id);
