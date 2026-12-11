-- Anonymous usage statistics (POST /v2/usage). Each browser sends at most one
-- report per finished UTC day; the worker adds it to these per-day counters
-- and discards it.
--
-- Privacy rule: nothing here may link a count to a person. No user id, install
-- id, session id, IP or timestamp finer than a day is ever stored, and no
-- table holds one row per report. Unique counts come from flags the extension
-- computes locally (first report or first play this week / month), summed here.
--
-- Days are UTC `YYYY-MM-DD`. Weeks are ISO weeks (Monday to Sunday).

-- Per game per day. `game_key` is `registry:<registry game id>` when the URL
-- matches a bundled registry game, otherwise the normalized URL (origin +
-- path). Non-registry rows are pruned after 45 days unless the URL has had a
-- calendar month with at least 5 monthly players, so a liked private page
-- does not linger (see pruneUsage in src/usage.ts).
CREATE TABLE usage_game_daily (
  day TEXT NOT NULL,
  game_key TEXT NOT NULL,
  registry_game_id TEXT,
  -- Reports that played the game that day.
  players INTEGER NOT NULL DEFAULT 0,
  -- play.first_ever: never played the game before that day.
  new_players INTEGER NOT NULL DEFAULT 0,
  -- play.first_this_week: summed over an ISO week = the week's unique players.
  weekly_players INTEGER NOT NULL DEFAULT 0,
  -- play.first_this_month: summed over a calendar month = the month's unique players.
  monthly_players INTEGER NOT NULL DEFAULT 0,
  -- play.first_this_week AND play.played_last_week.
  returning_players INTEGER NOT NULL DEFAULT 0,
  sessions INTEGER NOT NULL DEFAULT 0,
  -- Play-time buckets in minutes, [lower, upper). One per player-day.
  time_0_5 INTEGER NOT NULL DEFAULT 0,
  time_5_15 INTEGER NOT NULL DEFAULT 0,
  time_15_30 INTEGER NOT NULL DEFAULT 0,
  time_30_60 INTEGER NOT NULL DEFAULT 0,
  time_60_120 INTEGER NOT NULL DEFAULT 0,
  time_120_plus INTEGER NOT NULL DEFAULT 0,
  likes_added INTEGER NOT NULL DEFAULT 0,
  likes_removed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, game_key)
);

-- Per-game history (trending, retention) and the pruning popularity check.
CREATE INDEX idx_usage_game_daily_game_day ON usage_game_daily (game_key, day);

-- Per day across all installs.
CREATE TABLE usage_install_daily (
  day TEXT PRIMARY KEY,
  -- Reports received for the day = daily active installs.
  installs INTEGER NOT NULL DEFAULT 0,
  -- first_this_week: summed over an ISO week = weekly active installs.
  weekly_installs INTEGER NOT NULL DEFAULT 0,
  -- first_this_month: summed over a calendar month = monthly active installs.
  monthly_installs INTEGER NOT NULL DEFAULT 0,
  -- Reports with at least one counted played game.
  playing_installs INTEGER NOT NULL DEFAULT 0
);

-- Per day breakdowns. `dim` is one of library, tracked, browser, version;
-- `value` is the bucket, browser name or extension version.
CREATE TABLE usage_dim_daily (
  day TEXT NOT NULL,
  dim TEXT NOT NULL,
  value TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, dim, value)
);

CREATE INDEX idx_usage_dim_daily_dim_day ON usage_dim_daily (dim, day);
