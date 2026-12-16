-- =============================================================================
-- StoreVize Migration 006 — Per-Store Customer Social Logins (Google, Facebook,
-- Instagram, X, Apple)
-- =============================================================================

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS social_logins JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS provider_user_id TEXT NOT NULL DEFAULT '';
