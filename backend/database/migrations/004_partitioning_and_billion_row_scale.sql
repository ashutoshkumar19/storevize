-- =============================================================================
-- StoreVize Migration 004 — Billion-Row Scale Indexes, Full-Text Search &
-- Declarative Range Partitioned Archive Tables
-- =============================================================================

-- 1. Keyset / Cursor Pagination Composite Indexes (eliminates OFFSET scans)
CREATE INDEX IF NOT EXISTS idx_orders_store_cursor
  ON orders (store_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_products_store_cursor
  ON products (store_id, created_at DESC, id DESC)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_customers_store_cursor
  ON customers (store_id, created_at DESC, id DESC);

-- 2. BRIN Indexes for Billion-Row Time-Series Tables (100x smaller than B-tree)
CREATE INDEX IF NOT EXISTS idx_orders_created_brin
  ON orders USING BRIN (created_at);

CREATE INDEX IF NOT EXISTS idx_stock_movements_created_brin
  ON stock_movements USING BRIN (created_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_brin
  ON audit_logs USING BRIN (created_at);

CREATE INDEX IF NOT EXISTS idx_automation_logs_created_brin
  ON automation_logs USING BRIN (created_at);

CREATE INDEX IF NOT EXISTS idx_connector_sync_logs_created_brin
  ON connector_sync_logs USING BRIN (created_at);

-- 3. Full-Text Search GIN Index on Products Catalog
CREATE INDEX IF NOT EXISTS idx_products_fts_gin
  ON products USING GIN (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(sku, ''))
  );

-- 4. Declarative Range-Partitioned Archive Tables for Cold-Tier Retention
CREATE TABLE IF NOT EXISTS orders_archive (
  id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  status TEXT NOT NULL,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS orders_archive_default
  PARTITION OF orders_archive DEFAULT;

CREATE TABLE IF NOT EXISTS audit_logs_archive (
  id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  store_id TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS audit_logs_archive_default
  PARTITION OF audit_logs_archive DEFAULT;

CREATE TABLE IF NOT EXISTS stock_movements_archive (
  id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS stock_movements_archive_default
  PARTITION OF stock_movements_archive DEFAULT;
