-- =============================================================================
-- StoreVize Migration 007 — Customer Phone Country Dial Code
-- =============================================================================

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS phone_country_code TEXT NOT NULL DEFAULT '';
