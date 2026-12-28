-- Email addresses are stored as they are, no longer hashed. A hash can't be turned
-- back into its address, so the old ones go. No account in production had one.
ALTER TABLE users RENAME COLUMN email_hash TO email;
UPDATE users SET email = NULL;

-- Codes live ten minutes, so these are simply remade.
DROP TABLE email_codes;

CREATE TABLE email_codes (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'recover')),
  email TEXT NOT NULL,
  user_id TEXT,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_email_codes_lookup ON email_codes (purpose, email, user_id);

DROP TABLE dev_email_outbox;

-- Only written when EMAIL_DEV_OUTBOX=1 on a local dev host. Empty in production.
CREATE TABLE dev_email_outbox (
  email TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
