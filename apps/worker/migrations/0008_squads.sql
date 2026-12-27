-- Squads and avatars. Chat and its reports are gone.
DROP TABLE reports;

-- A packed avatar from the studio. Provider pictures are not collected any more.
ALTER TABLE users ADD COLUMN avatar TEXT;
ALTER TABLE users DROP COLUMN avatar_url;

-- Friends playing the same game. `moves` goes up each time they all move on, and
-- `history` is a JSON list of the addresses of games already played.
CREATE TABLE squads (
  id TEXT PRIMARY KEY,
  game_url TEXT,
  game_title TEXT,
  moves INTEGER NOT NULL DEFAULT 0,
  history TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

-- One squad per person. `away_since` is set while their browser says the game is closed.
CREATE TABLE squad_members (
  user_id TEXT PRIMARY KEY,
  squad_id TEXT NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0 CHECK (ready IN (0, 1)),
  joined_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  away_since INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE
);

CREATE INDEX idx_squad_members_squad ON squad_members (squad_id);

CREATE TABLE squad_invites (
  squad_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  from_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (squad_id, user_id),
  FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_squad_invites_user ON squad_invites (user_id, created_at DESC);
CREATE INDEX idx_squad_invites_from ON squad_invites (from_user_id);

-- Someone's newest curated games, without reading the rest: Discover and profiles.
CREATE INDEX idx_saved_games_newest ON saved_games (user_id, curated_at DESC, key) WHERE curated_key IS NOT NULL;

-- How many follow each person, so a profile doesn't count the rows on every view. The triggers
-- also see the rows that go when an account is deleted.
ALTER TABLE users ADD COLUMN follower_count INTEGER NOT NULL DEFAULT 0;
UPDATE users SET follower_count = (SELECT COUNT(*) FROM follows WHERE followed_user_id = users.id);

CREATE TRIGGER follows_count_insert AFTER INSERT ON follows
BEGIN
  UPDATE users SET follower_count = follower_count + 1 WHERE id = NEW.followed_user_id;
END;

CREATE TRIGGER follows_count_delete AFTER DELETE ON follows
BEGIN
  UPDATE users SET follower_count = follower_count - 1 WHERE id = OLD.followed_user_id;
END;

-- What someone still sees among the people they follow after being blocked. The one who blocked
-- them doesn't count it as a follower. It becomes a real follow again when the block ends.
CREATE TABLE hidden_follows (
  follower_user_id TEXT NOT NULL,
  followed_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_user_id, followed_user_id),
  FOREIGN KEY (follower_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (followed_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_hidden_follows_followed ON hidden_follows (followed_user_id);
