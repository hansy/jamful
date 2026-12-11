-- Hidden friend requests.
--
-- A hidden request is visible only to its sender, who sees it as an ordinary
-- pending outgoing request. The target never sees it (not in incoming, not in
-- pending_requests, cannot accept or decline it). Requests become hidden when
-- the target has blocked the sender or is invite_only at send time, and when
-- the target declines. This keeps blocks, settings and declines invisible to
-- the sender.
ALTER TABLE friend_requests ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1));

DROP INDEX IF EXISTS idx_friend_requests_to;
CREATE INDEX idx_friend_requests_to ON friend_requests (to_user_id, hidden, created_at DESC);
