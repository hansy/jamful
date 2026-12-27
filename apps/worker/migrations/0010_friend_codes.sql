-- The code someone gives out to be added as a friend, on its own or in a link. Made the first time
-- they look at it, and the same from then on. It replaces `friend_requests`, `invites` and
-- `users.friend_request_policy`, which nothing reads any more.
ALTER TABLE users ADD COLUMN friend_code TEXT;
CREATE UNIQUE INDEX idx_users_friend_code ON users (friend_code);
