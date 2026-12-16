-- =============================================================================
-- StoreVize Migration 005 — Markets Configuration & Shopper Account Auth
-- =============================================================================

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS supported_countries JSONB NOT NULL DEFAULT '["IN","US","GB","AE","SG","CA","AU","DE","FR"]'::jsonb,
  ADD COLUMN IF NOT EXISTS show_region_selector BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS password_salt TEXT NOT NULL DEFAULT '';
