-- Google and Bluesky sign-in, browser sign-in flows, saved games and follows on the server,
-- and the AT Protocol account behind each signed-up user.

ALTER TABLE users ADD COLUMN google_user_id TEXT;
CREATE UNIQUE INDEX idx_users_google_user_id ON users (google_user_id);

-- The person's own AT Protocol account, from Bluesky or any other host, once they have signed in with it.
ALTER TABLE users ADD COLUMN atproto_did TEXT;
ALTER TABLE users ADD COLUMN atproto_handle TEXT;
CREATE UNIQUE INDEX idx_users_atproto_did ON users (atproto_did);

-- One attempt to sign in with Google, X or Bluesky. `identity` is filled in when the
-- provider sends the person back, and the row is deleted when the extension
-- that started it collects the result.
CREATE TABLE oauth_flows (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'x', 'bluesky')),
  redirect_uri TEXT NOT NULL,
  -- For Google and X. Bluesky keeps its own, with a key, in `atproto_state` (encrypted).
  code_verifier TEXT,
  atproto_state TEXT,
  claim_challenge TEXT NOT NULL,
  -- Set when a signed-in user is adding a way to sign in.
  link_user_id TEXT,
  code_hash TEXT,
  identity TEXT,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (link_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_oauth_flows_expires ON oauth_flows (expires_at);

-- `key` names the record in the user's private AT Protocol space.
CREATE TABLE saved_games (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  -- Set while the game is curated, which makes it public. Also names its public record.
  curated_key TEXT,
  curated_at INTEGER,
  PRIMARY KEY (user_id, key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX idx_saved_games_curated ON saved_games (user_id, curated_key) WHERE curated_key IS NOT NULL;

CREATE TABLE follows (
  follower_user_id TEXT NOT NULL,
  followed_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_user_id, followed_user_id),
  CHECK (follower_user_id <> followed_user_id),
  FOREIGN KEY (follower_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (followed_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_follows_followed ON follows (followed_user_id, created_at DESC);

-- The AT Protocol account that holds a user's records: their own if they signed in with one
-- (users.atproto_did), otherwise one Jamful runs for them, whose `did` is null until it exists.
-- `handle` and `password_enc` are only for the ones Jamful runs. `session_enc` is null for
-- someone's own account once it has stopped letting Jamful in.
CREATE TABLE atproto_accounts (
  user_id TEXT PRIMARY KEY,
  did TEXT UNIQUE,
  handle TEXT UNIQUE,
  -- The username `handle` was made from. Differs from users.username_norm after a rename.
  handle_username TEXT,
  password_enc TEXT,
  session_enc TEXT,
  session_expires_at INTEGER NOT NULL DEFAULT 0,
  space TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  -- When there is work to do. Null when everything is in place.
  next_sync_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_atproto_accounts_due ON atproto_accounts (next_sync_at);

-- Records to bring in line with the tables above. `key` is a saved_games key, a curated_key or a DID.
-- `version` goes up on every change, so one made during a sync isn't lost.
CREATE TABLE atproto_dirty (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('saved', 'friend', 'follow', 'curated')),
  key TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, kind, key),
  FOREIGN KEY (user_id) REFERENCES atproto_accounts(user_id) ON DELETE CASCADE
);

-- Accounts no longer in use, until the AT Protocol server confirms. One that Jamful ran is deleted.
-- Someone's own (`session_enc` is set) stays, and only what Jamful put in it is removed.
CREATE TABLE atproto_deletions (
  did TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_enc TEXT,
  curated_keys TEXT NOT NULL DEFAULT '[]',
  failures INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL
);
