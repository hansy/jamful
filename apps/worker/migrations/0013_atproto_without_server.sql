-- Without a server of its own, Jamful only syncs accounts that already exist. Everyone else stays due
-- (see src/atproto/sync.ts), so the job that runs every 5 minutes must not read through them.
CREATE INDEX idx_atproto_accounts_due_existing ON atproto_accounts (next_sync_at) WHERE did IS NOT NULL;
