-- Social v2: usernames, friends, blocks, invites, email verification.
--
-- D1 always enforces foreign keys, and DROP TABLE performs an implicit
-- DELETE that fires ON DELETE CASCADE in every child table. To rebuild
-- `users` without losing rows, this migration:
--   1. builds `users_v2` from `users`,
--   2. copies child-table rows it keeps into constraint-free staging tables,
--   3. drops every child table of `users`, then `users` itself (nothing left
--      to cascade into), and renames `users_v2` to `users`,
--   4. creates the v2 child tables and fills them from the staging tables.
-- Note: keep this file free of semicolons inside comments and literals.

-- 1. New users table ---------------------------------------------------------

CREATE TABLE users_v2 (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_norm TEXT NOT NULL UNIQUE,
  username_is_generated INTEGER NOT NULL DEFAULT 1
    CHECK (username_is_generated IN (0, 1)),
  username_changed_at INTEGER,
  x_user_id TEXT UNIQUE,
  x_username TEXT,
  email_hash TEXT UNIQUE,
  friend_request_policy TEXT NOT NULL DEFAULT 'anyone'
    CHECK (friend_request_policy IN ('anyone', 'invite_only')),
  avatar_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL
);

-- Existing users keep their X handle (lowercased) as username when it fits the
-- custom rules, is not reserved, and no earlier user already claimed it.
-- Everyone else gets a deterministic generated-style name. Generated names
-- always contain hyphens, which custom names never do, so they cannot collide.
WITH
adj(i, w) AS (VALUES
  (0, 'swift'), (1, 'brave'), (2, 'calm'), (3, 'clever'), (4, 'cosmic'),
  (5, 'crisp'), (6, 'daring'), (7, 'eager'), (8, 'fancy'), (9, 'gentle'),
  (10, 'happy'), (11, 'jolly'), (12, 'keen'), (13, 'lively'), (14, 'lucky'),
  (15, 'mellow'), (16, 'mighty'), (17, 'nimble'), (18, 'noble'), (19, 'plucky'),
  (20, 'quick'), (21, 'quiet'), (22, 'rapid'), (23, 'sunny'), (24, 'sly'),
  (25, 'snappy'), (26, 'steady'), (27, 'sturdy'), (28, 'tidy'), (29, 'witty'),
  (30, 'zesty'), (31, 'bold')
),
noun(i, w) AS (VALUES
  (0, 'otter'), (1, 'falcon'), (2, 'panda'), (3, 'tiger'), (4, 'koala'),
  (5, 'badger'), (6, 'beaver'), (7, 'bison'), (8, 'cobra'), (9, 'crane'),
  (10, 'dingo'), (11, 'eagle'), (12, 'ferret'), (13, 'gecko'), (14, 'heron'),
  (15, 'ibis'), (16, 'jaguar'), (17, 'lemur'), (18, 'lynx'), (19, 'marmot'),
  (20, 'newt'), (21, 'ocelot'), (22, 'owl'), (23, 'puffin'), (24, 'quokka'),
  (25, 'raven'), (26, 'salmon'), (27, 'tapir'), (28, 'walrus'), (29, 'yak'),
  (30, 'zebra'), (31, 'fox')
),
reserved(w) AS (VALUES
  ('jamful'), ('admin'), ('administrator'), ('support'), ('official'), ('mod'),
  ('mods'), ('moderator'), ('moderators'), ('staff'), ('help'), ('system'),
  ('root'), ('null'), ('undefined'), ('me'), ('you'), ('everyone'), ('here'),
  ('sysadmin'), ('team'), ('security'), ('api'), ('www')
),
base AS (
  SELECT
    u.*,
    lower(coalesce(u.x_username, '')) AS h,
    row_number() OVER (ORDER BY u.created_at, u.id) - 1 AS k
  FROM users u
),
flagged AS (
  SELECT
    b.*,
    CASE
      WHEN length(b.h) BETWEEN 3 AND 20
        AND b.h NOT GLOB '*[^a-z0-9_]*'
        AND instr(b.h, 'jamful') = 0
        AND b.h NOT IN (SELECT w FROM reserved)
        AND replace(b.h, '_', '') NOT IN (SELECT w FROM reserved)
      THEN 1 ELSE 0
    END AS ok
  FROM base b
),
picked AS (
  SELECT
    f.*,
    row_number() OVER (PARTITION BY f.ok, f.h ORDER BY f.created_at, f.id) AS hr
  FROM flagged f
)
INSERT INTO users_v2 (
  id,
  username,
  username_norm,
  username_is_generated,
  username_changed_at,
  x_user_id,
  x_username,
  email_hash,
  friend_request_policy,
  avatar_url,
  created_at,
  updated_at,
  last_login_at
)
SELECT
  p.id,
  CASE WHEN p.ok = 1 AND p.hr = 1 THEN p.h ELSE g.name END,
  CASE WHEN p.ok = 1 AND p.hr = 1 THEN p.h ELSE g.name END,
  CASE WHEN p.ok = 1 AND p.hr = 1 THEN 0 ELSE 1 END,
  NULL,
  p.x_user_id,
  p.x_username,
  NULL,
  'anyone',
  NULLIF(trim(p.avatar_url), ''),
  p.created_at,
  p.updated_at,
  p.last_login_at
FROM picked p
JOIN (
  SELECT
    b2.id AS id,
    (SELECT w FROM adj WHERE i = b2.k % 32) || '-' ||
    (SELECT w FROM noun WHERE i = (b2.k / 32) % 32) || '-' ||
    CAST(100 + ((b2.k / 1024) % 900) AS TEXT) AS name
  FROM base b2
) g ON g.id = p.id;

-- 2. Stage child rows we keep ------------------------------------------------

CREATE TABLE mig_follow_edges (
  follower_user_id TEXT NOT NULL,
  followee_user_id TEXT NOT NULL,
  synced_at INTEGER NOT NULL
);

INSERT INTO mig_follow_edges (follower_user_id, followee_user_id, synced_at)
SELECT follower_user_id, followee_user_id, synced_at FROM jamful_follow_edges;

CREATE TABLE mig_presence (
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

INSERT INTO mig_presence (user_id, session_id, game_id, started_at, last_seen_at)
SELECT user_id, session_id, game_id, started_at, last_seen_at FROM presence_current;

-- 3. Drop v1 child tables, then swap users ----------------------------------

DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS presence_current;
DROP TABLE IF EXISTS jamful_follow_edges;
DROP TABLE IF EXISTS graph_sync_runs;
DROP TABLE IF EXISTS oauth_credentials;
DROP TABLE users;
ALTER TABLE users_v2 RENAME TO users;

-- 4. v2 tables ---------------------------------------------------------------

CREATE TABLE friendships (
  user_id TEXT NOT NULL,
  friend_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_user_id),
  CHECK (user_id <> friend_user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (friend_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_friendships_friend ON friendships (friend_user_id);

CREATE TABLE friend_requests (
  from_user_id TEXT NOT NULL,
  to_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_user_id, to_user_id),
  CHECK (from_user_id <> to_user_id),
  FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_friend_requests_to ON friend_requests (to_user_id, created_at DESC);

CREATE TABLE blocks (
  blocker_user_id TEXT NOT NULL,
  blocked_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  CHECK (blocker_user_id <> blocked_user_id),
  FOREIGN KEY (blocker_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (blocked_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_blocks_blocked ON blocks (blocked_user_id);

CREATE TABLE invites (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_invites_user ON invites (user_id, expires_at DESC);

CREATE TABLE email_codes (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'recover')),
  email_hash TEXT NOT NULL,
  user_id TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_email_codes_lookup ON email_codes (purpose, email_hash, user_id);

CREATE TABLE username_holds (
  username_norm TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_username_holds_user ON username_holds (user_id);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE INDEX idx_rate_limits_window ON rate_limits (window_start);

-- Only written when EMAIL_DEV_OUTBOX=1 on a local dev host. Empty in production.
CREATE TABLE dev_email_outbox (
  email_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE presence_current (
  user_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT,
  join_url TEXT,
  started_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_presence_current_started ON presence_current (started_at DESC);

-- 5. Fill v2 tables from staging --------------------------------------------

-- Mutual follow pairs become friendships (both directions already present).
INSERT OR IGNORE INTO friendships (user_id, friend_user_id, created_at)
SELECT e.follower_user_id, e.followee_user_id, max(e.synced_at, r.synced_at)
FROM mig_follow_edges e
JOIN mig_follow_edges r
  ON r.follower_user_id = e.followee_user_id
  AND r.followee_user_id = e.follower_user_id
WHERE e.follower_user_id <> e.followee_user_id
  AND EXISTS (SELECT 1 FROM users WHERE id = e.follower_user_id)
  AND EXISTS (SELECT 1 FROM users WHERE id = e.followee_user_id);

-- One-way follows become pending requests from follower to followee.
INSERT OR IGNORE INTO friend_requests (from_user_id, to_user_id, created_at)
SELECT e.follower_user_id, e.followee_user_id, e.synced_at
FROM mig_follow_edges e
WHERE e.follower_user_id <> e.followee_user_id
  AND NOT EXISTS (
    SELECT 1 FROM mig_follow_edges r
    WHERE r.follower_user_id = e.followee_user_id
      AND r.followee_user_id = e.follower_user_id
  )
  AND EXISTS (SELECT 1 FROM users WHERE id = e.follower_user_id)
  AND EXISTS (SELECT 1 FROM users WHERE id = e.followee_user_id);

-- v1 registry game ids are hostnames. The v1 UserPresenceDO alarm still
-- clears these rows when the old session expires.
INSERT OR IGNORE INTO presence_current (
  user_id, session_id, url, title, join_url, started_at, last_seen_at
)
SELECT p.user_id, p.session_id, 'https://' || lower(p.game_id), NULL, NULL, p.started_at, p.last_seen_at
FROM mig_presence p
WHERE EXISTS (SELECT 1 FROM users WHERE id = p.user_id);

DROP TABLE mig_follow_edges;
DROP TABLE mig_presence;
