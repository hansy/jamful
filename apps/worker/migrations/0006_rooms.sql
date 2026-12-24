-- Rooms: email sign-up, reports, and a cheaper presence table.

-- Sign-in codes now go to addresses with no account yet, so `user_id` becomes
-- optional. Codes live ten minutes, so the table is simply remade.
DROP TABLE email_codes;

CREATE TABLE email_codes (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'recover')),
  email_hash TEXT NOT NULL,
  user_id TEXT,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_email_codes_lookup ON email_codes (purpose, email_hash, user_id);

-- Reports about people met in a room. Read by the owner, never by users.
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT,
  reported_id TEXT NOT NULL,
  game_url TEXT NOT NULL,
  text TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (reported_id) REFERENCES users(id) ON DELETE CASCADE
);

-- The feed looks rows up by user, and the index doubled the cost of each write.
DROP INDEX idx_presence_current_started;
